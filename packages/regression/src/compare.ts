import {
  DEFAULT_COMPARISON_OPTIONS,
  STACKNEXT_COMPARISON_FORMAT,
  STACKNEXT_REGRESSION_FORMAT_VERSION,
  REGRESSION_LIMITATIONS,
  type RegressionSeverity,
  type RegressionStatus,
} from './constants.js'
import { createComparisonId } from './capture.js'
import { compareEnvironments } from './environment.js'
import { compareStrings } from './compare-aggregate.js'
import { SEVERITY_RANK } from './compare-metrics.js'
import { compareScenario } from './compare-scenario.js'
import type {
  Baseline,
  Comparison,
  ComparisonOptions,
  ComparisonSummary,
  ScenarioComparison,
  TestRun,
} from './schema.js'
import { comparisonOptionsSchema } from './schema.js'

function summaryOf(scenarios: ScenarioComparison[]): ComparisonSummary {
  return {
    scenarios: scenarios.length,
    regressed: scenarios.filter((scenario) => scenario.status === 'regressed').length,
    improved: scenarios.filter((scenario) => scenario.status === 'improved').length,
    unchanged: scenarios.filter((scenario) => scenario.status === 'unchanged').length,
    inconclusive: scenarios.filter((scenario) => scenario.status === 'inconclusive').length,
  }
}

/**
 * Compares a saved baseline with a candidate run. Ids and timestamps are never
 * used to match scenarios or traces; matching uses the stored stable keys.
 */
export function compareBaseline(
  baseline: Baseline,
  candidate: TestRun,
  options: Partial<ComparisonOptions> = {},
  meta: { id?: string; now?: number } = {},
): Comparison {
  const resolved = comparisonOptionsSchema.parse({
    ...DEFAULT_COMPARISON_OPTIONS,
    ...options,
  })
  const differences = compareEnvironments(baseline.environment, candidate.environment)
  const baselineRuleSet = baseline.environment.diagnostics?.ruleSetVersion ?? null
  const candidateRuleSet = candidate.environment.diagnostics?.ruleSetVersion ?? null
  const ruleSetKnown = baselineRuleSet !== null && candidateRuleSet !== null
  const ruleSetCompatible = ruleSetKnown && baselineRuleSet === candidateRuleSet
  if (!ruleSetCompatible) {
    const field = 'diagnostics.ruleSetVersion'
    if (!differences.some((difference) => difference.field === field)) {
      differences.push({
        field,
        baseline: baselineRuleSet === null ? 'unknown' : String(baselineRuleSet),
        candidate: candidateRuleSet === null ? 'unknown' : String(candidateRuleSet),
      })
      differences.sort((a, b) => compareStrings(a.field, b.field))
    }
  }
  if (baseline.projectName !== candidate.projectName) {
    differences.push({
      field: 'projectName',
      baseline: baseline.projectName,
      candidate: candidate.projectName,
    })
    differences.sort((a, b) => compareStrings(a.field, b.field))
  }
  const environmentCompatible = differences.length === 0
  const warnings: string[] = []
  if (!ruleSetCompatible) {
    warnings.push(
      `Diagnostics rule set versions are ${ruleSetKnown ? 'different' : 'unknown'} (baseline ${baselineRuleSet ?? 'unknown'}, candidate ${candidateRuleSet ?? 'unknown'}); captured findings cannot be compared as equivalent.`,
    )
  }
  if (!environmentCompatible && resolved.ignoreEnvironment) {
    warnings.push(
      'Environment differences were explicitly ignored. Results are reported but remain environment-sensitive.',
    )
  }
  if (candidate.status !== 'completed') {
    warnings.push(
      `Candidate run ${candidate.id} is ${candidate.status}; no regression verdict is inferred from it.`,
    )
  }
  if (baseline.stats.incompleteSamples > 0) {
    warnings.push(
      `Baseline ${baseline.id} contains ${baseline.stats.incompleteSamples} incomplete sample(s).`,
    )
  }
  if (candidate.stats.incompleteSamples > 0) {
    warnings.push(
      `Candidate ${candidate.id} contains ${candidate.stats.incompleteSamples} incomplete sample(s).`,
    )
  }

  const baselineById = new Map(
    baseline.scenarios.map((scenario) => [scenario.identity.id, scenario]),
  )
  const candidateById = new Map(
    candidate.scenarios.map((scenario) => [scenario.identity.id, scenario]),
  )
  const scenarioIds = [...new Set([...baselineById.keys(), ...candidateById.keys()])].sort(
    compareStrings,
  )
  const scenarios = scenarioIds.map((id) =>
    compareScenario({
      baseline: baselineById.get(id) ?? null,
      candidate: candidateById.get(id) ?? null,
      options: resolved,
      environmentCompatible,
      environmentIgnored: resolved.ignoreEnvironment,
      diagnosticsCompatible: ruleSetCompatible,
      candidateStatus: candidate.status,
    }),
  )

  const summary = summaryOf(scenarios)
  let status: RegressionStatus
  let severity: RegressionSeverity = 'none'
  if (!ruleSetCompatible) {
    status = 'inconclusive'
  } else if (!environmentCompatible && !resolved.ignoreEnvironment) {
    status = 'inconclusive'
  } else if (candidate.status !== 'completed') {
    status = 'inconclusive'
  } else if (summary.regressed > 0) {
    status = 'regressed'
    severity = scenarios
      .filter((scenario) => scenario.status === 'regressed')
      .reduce<RegressionSeverity>(
        (worst, scenario) =>
          (SEVERITY_RANK[scenario.severity] ?? 0) > (SEVERITY_RANK[worst] ?? 0)
            ? scenario.severity
            : worst,
        'none',
      )
  } else if (summary.inconclusive > 0) {
    status = 'inconclusive'
  } else if (summary.improved > 0) {
    status = 'improved'
  } else {
    status = 'unchanged'
  }

  return {
    format: STACKNEXT_COMPARISON_FORMAT,
    version: STACKNEXT_REGRESSION_FORMAT_VERSION,
    id: meta.id ?? createComparisonId(),
    projectName: candidate.projectName,
    createdAt: meta.now ?? Date.now(),
    baselineId: baseline.id,
    candidateId: candidate.id,
    status,
    severity,
    environment: {
      compatible: environmentCompatible,
      ignored: resolved.ignoreEnvironment,
      differences: differences.slice(0, 50),
    },
    options: resolved,
    summary,
    scenarios,
    warnings: [...new Set(warnings)].slice(0, 50),
    limitations: [...REGRESSION_LIMITATIONS],
  }
}
