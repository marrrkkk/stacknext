import type {
  CapturedFinding,
  CapturedSample,
  CapturedScenario,
  CapturedTrace,
  ComparisonOptions,
  ScenarioComparison,
  TestRun,
} from './schema.js'
import { median } from './compare-metrics.js'

interface SideAggregate {
  samples: CapturedSample[]
  verified: CapturedSample[]
  incomplete: CapturedSample[]
  tracesByKey: Map<string, CapturedTrace[]>
  traceKeys: Set<string>
  findings: Map<string, CapturedFinding>
  variableTraceShape: boolean
}

export interface ScenarioComparisonInput {
  baseline: CapturedScenario | null
  candidate: CapturedScenario | null
  options: ComparisonOptions
  environmentCompatible: boolean
  environmentIgnored: boolean
  diagnosticsCompatible: boolean
  candidateStatus: TestRun['status']
}

export function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

export function aggregate(scenario: CapturedScenario | null): SideAggregate {
  if (!scenario) {
    return {
      samples: [],
      verified: [],
      incomplete: [],
      tracesByKey: new Map(),
      traceKeys: new Set(),
      findings: new Map(),
      variableTraceShape: false,
    }
  }
  const verified = scenario.samples.filter(
    (sample) => sample.correlation.status === 'verified' && sample.correlation.traces.length > 0,
  )
  const incomplete = scenario.samples.filter(
    (sample) => sample.correlation.status !== 'verified' || sample.correlation.traces.length === 0,
  )
  const tracesByKey = new Map<string, CapturedTrace[]>()
  const traceKeys = new Set<string>()
  for (const sample of verified) {
    for (const trace of sample.correlation.traces) {
      const existing = tracesByKey.get(trace.key)
      if (existing) existing.push(trace)
      else tracesByKey.set(trace.key, [trace])
      traceKeys.add(trace.key)
    }
  }
  const findings = new Map<string, CapturedFinding>()
  const sampleFindings = verified.flatMap((sample) => sample.findings)
  const sourceFindings = sampleFindings.length > 0 ? sampleFindings : scenario.findings
  for (const finding of sourceFindings) {
    if (!findings.has(finding.key)) findings.set(finding.key, finding)
  }
  const variableTraceShape = verified.some((sample) => {
    const keys = new Set(sample.correlation.traces.map((trace) => trace.key))
    if (keys.size !== traceKeys.size) return true
    for (const key of traceKeys) {
      if (!keys.has(key)) return true
    }
    return false
  })
  return {
    samples: scenario.samples,
    verified,
    incomplete,
    tracesByKey,
    traceKeys,
    findings,
    variableTraceShape,
  }
}

export function sideSummary(side: SideAggregate): ScenarioComparison['baseline'] {
  return {
    samples: side.samples.length,
    verifiedSamples: side.verified.length,
    incompleteSamples: side.incomplete.length,
    traces: [...side.tracesByKey.values()].reduce((sum, traces) => sum + traces.length, 0),
    findings: side.findings.size,
  }
}

export function perSampleValues(
  side: SideAggregate,
  traceKey: string | null,
  selector: (traces: CapturedTrace[]) => number[],
): number[] {
  const values: number[] = []
  for (const sample of side.verified) {
    const traces = sample.correlation.traces.filter(
      (trace) => traceKey === null || trace.key === traceKey,
    )
    if (traceKey !== null && traces.length === 0) continue
    const selected = selector(traces)
    const value = median(selected)
    if (value !== null) values.push(value)
  }
  return values
}

export function countPerSample(
  side: SideAggregate,
  traceKey: string | null,
  selector: (traces: CapturedTrace[]) => number,
): number[] {
  const values: number[] = []
  for (const sample of side.verified) {
    const traces = sample.correlation.traces.filter(
      (trace) => traceKey === null || trace.key === traceKey,
    )
    if (traceKey !== null && traces.length === 0) continue
    values.push(selector(traces))
  }
  return values
}

export function spanKeySet(traces: CapturedTrace[]): Set<string> {
  return new Set(traces.flatMap((trace) => trace.spans.map((span) => span.key)))
}

export function traceSpanDurationValues(
  side: SideAggregate,
  traceKey: string,
  spanKey: string,
): number[] {
  const values: number[] = []
  for (const sample of side.verified) {
    const matching = sample.correlation.traces.filter((trace) => trace.key === traceKey)
    if (matching.length === 0) continue
    const durations = matching.flatMap((trace) =>
      trace.spans.filter((span) => span.key === spanKey).map((span) => span.durationMs),
    )
    const value = median(durations)
    if (value !== null) values.push(value)
  }
  return values
}

export function queryDurationValues(
  side: SideAggregate,
  traceKey: string,
  queryKey: string,
): { values: number[]; nulls: number } {
  const values: number[] = []
  let nulls = 0
  for (const sample of side.verified) {
    const matching = sample.correlation.traces.filter((trace) => trace.key === traceKey)
    if (matching.length === 0) continue
    const durations: number[] = []
    for (const query of matching.flatMap((trace) => trace.queries)) {
      if (query.key !== queryKey) continue
      if (query.durationMs === null) nulls += 1
      else durations.push(query.durationMs)
    }
    const value = median(durations)
    if (value !== null) values.push(value)
  }
  return { values, nulls }
}

export function findingCounts(side: SideAggregate): Map<string, number> {
  const counts = new Map<string, number>()
  for (const sample of side.verified) {
    for (const finding of sample.findings) {
      counts.set(finding.key, (counts.get(finding.key) ?? 0) + 1)
    }
  }
  if (counts.size === 0) {
    for (const finding of side.findings.values()) counts.set(finding.key, 1)
  }
  return counts
}
