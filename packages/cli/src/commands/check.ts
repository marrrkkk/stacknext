import type { Command } from 'commander'
import {
  compareBaseline,
  loadBaseline,
  loadRun,
  saveComparison,
  type Comparison,
  type ComparisonOptions,
  type RegressionMetric,
  type RegressionStatus,
} from '@stacknext/regression'
import { printBanner, style } from '../output.js'
import { detectProject } from '../project.js'
import { CLI_VERSION } from '../version.js'

interface CheckOptions {
  json?: boolean
  /** Commander sets this to false when `--no-save` is passed. */
  save?: boolean
  failOn?: string
  minSamples?: string
  durationRegressionPct?: string
  countRegressionMin?: string
}

type CheckVerdictStatus = 'verified' | 'failed' | 'inconclusive'

interface CheckChange {
  key: string
  label: string
  baselineValue: number | null
  candidateValue: number | null
  delta: number | null
  status: RegressionStatus
}

interface CheckVerdict {
  status: CheckVerdictStatus
  /** The underlying deterministic comparison status, always preserved. */
  comparisonStatus: RegressionStatus
  headline: string
  scenarioId: string
  changes: CheckChange[]
  limitations: string[]
}

const HEADLINE: Record<RegressionStatus, string> = {
  improved: 'Verified — the fix measurably improved the captured sample.',
  unchanged: 'Verified — no measurable regression against the baseline.',
  regressed: 'Failed — a deterministic regression is present in the candidate sample.',
  inconclusive: 'Inconclusive — correlation, environment or sample limits prevent a verdict.',
}

function isFocusMetric(metric: RegressionMetric): boolean {
  return (
    metric.key.endsWith(':queries') ||
    metric.key.endsWith(':duration') ||
    metric.key.endsWith(':errors') ||
    metric.key.startsWith('finding:')
  )
}

/**
 * Maps a deterministic comparison to a plain "verify a fix" verdict. It never
 * upgrades `inconclusive` to a pass and never claims causality; the raw
 * comparison status is always carried alongside the human headline.
 */
export function verdictFromComparison(comparison: Comparison): CheckVerdict {
  const status: CheckVerdictStatus =
    comparison.status === 'regressed'
      ? 'failed'
      : comparison.status === 'inconclusive'
        ? 'inconclusive'
        : 'verified'
  const changes: CheckChange[] = []
  const push = (metric: RegressionMetric): void => {
    changes.push({
      key: metric.key,
      label: metric.label,
      baselineValue: metric.baselineValue,
      candidateValue: metric.candidateValue,
      delta: metric.delta,
      status: metric.status,
    })
  }
  for (const scenario of comparison.scenarios) {
    // A failed verdict must always show what drove it, even when the driver
    // is a span-level metric outside the focus set.
    const drivers =
      status === 'failed'
        ? scenario.metrics.filter((metric) => metric.status === 'regressed')
        : []
    for (const metric of drivers) push(metric)
    const focus = scenario.metrics.filter(isFocusMetric)
    for (const metric of focus) {
      if (!changes.some((change) => change.key === metric.key)) push(metric)
    }
  }
  return {
    status,
    comparisonStatus: comparison.status,
    headline: HEADLINE[comparison.status],
    scenarioId: comparison.scenarios[0]?.scenarioId ?? 'none',
    changes: changes.slice(0, 20),
    limitations: [
      'Verdicts describe the captured sample only; they are not proof of a cause.',
      'A sample is verified only by the injected trace id plus a server span parented to the injected span id.',
      ...comparison.limitations.slice(0, 3),
    ],
  }
}

function numberOption(
  value: string | undefined,
  fallback: number,
  label: string,
  bounds: { min: number; max: number; integer?: boolean },
): number {
  if (value === undefined) return fallback
  const parsed = Number(value)
  const kind = bounds.integer ? 'an integer' : 'a number'
  if (
    !Number.isFinite(parsed) ||
    parsed < bounds.min ||
    parsed > bounds.max ||
    (bounds.integer === true && !Number.isInteger(parsed))
  ) {
    throw new Error(
      `${label} must be ${kind} between ${bounds.min} and ${bounds.max}`,
    )
  }
  return parsed
}

/** Parses comparison thresholds with the same bounds as `comparisonOptionsSchema`. */
export function comparisonOptionsFrom(options: CheckOptions): Partial<ComparisonOptions> {
  return {
    minSamples: numberOption(options.minSamples, 3, 'min-samples', {
      min: 1,
      max: 100,
      integer: true,
    }),
    durationRegressionPct: numberOption(options.durationRegressionPct, 20, 'duration-regression-pct', {
      min: 0,
      max: 10_000,
    }),
    countRegressionMin: numberOption(options.countRegressionMin, 1, 'count-regression-min', {
      min: 1,
      max: 1_000,
      integer: true,
    }),
  }
}

function parseFailOn(value: string | undefined): 'regression' | 'inconclusive' | 'any' | null {
  if (!value) return null
  if (value === 'regression' || value === 'regressed') return 'regression'
  if (value === 'inconclusive' || value === 'any') return value
  throw new Error('Invalid --fail-on value. Use regression, inconclusive or any.')
}

function formatValue(value: number | null): string {
  return value === null ? 'unmeasured' : String(value)
}

function printVerdict(verdict: CheckVerdict): void {
  const color =
    verdict.status === 'verified'
      ? style.green
      : verdict.status === 'failed'
        ? style.red
        : style.yellow
  console.log(color(`${verdict.status.toUpperCase()} — ${verdict.headline}`))
  console.log(style.dim(`comparison status: ${verdict.comparisonStatus} · scenario: ${verdict.scenarioId}`))
  if (verdict.changes.length > 0) {
    console.log('')
    for (const change of verdict.changes) {
      const arrow = `${formatValue(change.baselineValue)} → ${formatValue(change.candidateValue)}`
      console.log(`  ${change.label}: ${arrow}${change.delta === null ? '' : ` (${change.delta >= 0 ? '+' : ''}${change.delta})`} · ${change.status}`)
    }
  }
  console.log('')
  for (const limitation of verdict.limitations) console.log(style.dim(`· ${limitation}`))
}

export async function runCheck(
  baselineId: string,
  candidateId: string,
  options: CheckOptions,
  cwd = process.cwd(),
): Promise<number> {
  if (!/^base-[0-9a-f]{16}$/.test(baselineId)) throw new Error(`Invalid baseline id "${baselineId}"`)
  if (!/^run-[0-9a-f]{16}$/.test(candidateId)) throw new Error(`Invalid candidate run id "${candidateId}"`)
  const project = await detectProject(cwd)
  const [baseline, candidate] = await Promise.all([
    loadBaseline(project.dir, baselineId),
    loadRun(project.dir, candidateId),
  ])
  const comparison = compareBaseline(baseline, candidate, comparisonOptionsFrom(options))
  const verdict = verdictFromComparison(comparison)
  const savedPath = options.save === false ? null : await saveComparison(project.dir, comparison)

  const failOn = parseFailOn(options.failOn)
  const failed =
    (failOn === 'regression' && comparison.status === 'regressed') ||
    (failOn === 'inconclusive' && comparison.status === 'inconclusive') ||
    (failOn === 'any' && comparison.status !== 'improved' && comparison.status !== 'unchanged')
  const exitCode = failed ? 1 : 0

  if (options.json) {
    console.log(JSON.stringify({ verdict, comparison, path: savedPath, exitCode }, null, 2))
    return exitCode
  }
  printBanner(CLI_VERSION)
  printVerdict(verdict)
  if (savedPath) console.log(style.dim(`Saved comparison ${savedPath}`))
  if (exitCode !== 0) console.log(style.red(`Failing because --fail-on ${failOn} matched ${comparison.status}.`))
  else if (!failOn) console.log(style.dim('Report-only: use --fail-on regression to gate CI.'))
  return exitCode
}

export function registerCheckCommand(program: Command, cwd: string): void {
  program
    .command('check')
    .description('Turn a baseline and candidate run into a plain before/after fix verdict')
    .argument('<baseline-id>', 'baseline id (base-...)')
    .argument('<candidate-run-id>', 'candidate run id (run-...)')
    .option('--json', 'print machine-readable JSON')
    .option('--no-save', 'do not persist the comparison')
    .option('--fail-on <status>', 'exit 1 when comparison is regression, inconclusive or any')
    .option('--min-samples <number>', 'minimum verified samples per side (default 3)')
    .option('--duration-regression-pct <number>', 'duration regression percent threshold (default 20)')
    .option('--count-regression-min <number>', 'minimum count increase (default 1)')
    .action(async (baselineId: string, candidateId: string, options: CheckOptions) => {
      const code = await runCheck(baselineId, candidateId, options, cwd)
      if (code !== 0) process.exitCode = code
    })
}
