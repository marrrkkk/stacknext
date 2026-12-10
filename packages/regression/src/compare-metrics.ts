import type { RegressionSeverity, RegressionStatus } from './constants.js'
import type { ComparisonOptions, RegressionMetric } from './schema.js'

export const SEVERITY_RANK: Record<RegressionSeverity, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle] ?? null
  const left = sorted[middle - 1]
  const right = sorted[middle]
  return left === undefined || right === undefined ? null : (left + right) / 2
}

export function round(value: number, digits = 3): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function durationSeverity(
  deltaMs: number,
  percent: number | null,
): RegressionSeverity {
  if (deltaMs >= 100 || (percent !== null && percent >= 100)) return 'high'
  if (deltaMs >= 50 || (percent !== null && percent >= 50)) return 'medium'
  return 'low'
}

export function durationMetric(input: {
  key: string
  label: string
  baselineValues: number[]
  candidateValues: number[]
  minSamples: number
  options: ComparisonOptions
  baselineNulls?: number
  candidateNulls?: number
}): RegressionMetric {
  const baselineMedian = median(input.baselineValues)
  const candidateMedian = median(input.candidateValues)
  const sampleCount = Math.min(input.baselineValues.length, input.candidateValues.length)
  const nulls = (input.baselineNulls ?? 0) + (input.candidateNulls ?? 0)
  if (nulls > 0) {
    return {
      key: input.key,
      label: input.label,
      kind: 'duration',
      status: 'inconclusive',
      severity: 'none',
      baselineValue: baselineMedian === null ? null : round(baselineMedian),
      candidateValue: candidateMedian === null ? null : round(candidateMedian),
      delta: null,
      percent: null,
      sampleCount,
      note: 'One or more durations are null (unmeasured). Null is never treated as zero.',
      unmeasured: true,
    }
  }
  if (
    baselineMedian === null ||
    candidateMedian === null ||
    input.baselineValues.length < input.minSamples ||
    input.candidateValues.length < input.minSamples
  ) {
    return {
      key: input.key,
      label: input.label,
      kind: 'duration',
      status: 'inconclusive',
      severity: 'none',
      baselineValue: baselineMedian === null ? null : round(baselineMedian),
      candidateValue: candidateMedian === null ? null : round(candidateMedian),
      delta: null,
      percent: null,
      sampleCount,
      note: `At least ${input.minSamples} measured values per side are required.`,
    }
  }
  const delta = candidateMedian - baselineMedian
  const percent = baselineMedian > 0 ? (delta / baselineMedian) * 100 : null
  let status: RegressionStatus = 'unchanged'
  if (
    delta > 0 &&
    delta >= input.options.durationRegressionMs &&
    (percent === null || percent >= input.options.durationRegressionPct)
  ) {
    status = 'regressed'
  } else if (
    delta < 0 &&
    Math.abs(delta) >= input.options.durationImprovementMs &&
    (percent === null || -percent >= input.options.durationImprovementPct)
  ) {
    status = 'improved'
  }
  return {
    key: input.key,
    label: input.label,
    kind: 'duration',
    status,
    severity:
      status === 'regressed' ? durationSeverity(Math.abs(delta), percent) : 'none',
    baselineValue: round(baselineMedian),
    candidateValue: round(candidateMedian),
    delta: round(delta),
    percent: percent === null ? null : round(percent, 1),
    sampleCount,
  }
}

export function countMetric(input: {
  key: string
  label: string
  kind: 'count' | 'test-status' | 'error' | 'finding'
  baselineValue: number
  candidateValue: number
  sampleCount: number
  options: ComparisonOptions
}): RegressionMetric {
  const delta = input.candidateValue - input.baselineValue
  let status: RegressionStatus = 'unchanged'
  if (delta >= input.options.countRegressionMin) status = 'regressed'
  else if (delta <= -input.options.countRegressionMin) status = 'improved'
  const severity: RegressionSeverity =
    status !== 'regressed'
      ? 'none'
      : input.kind === 'error' ||
          input.kind === 'finding' ||
          input.kind === 'test-status'
        ? 'high'
        : 'medium'
  return {
    key: input.key,
    label: input.label,
    kind: input.kind,
    status,
    severity,
    baselineValue: round(input.baselineValue),
    candidateValue: round(input.candidateValue),
    delta: round(delta),
    percent:
      input.baselineValue > 0 ? round((delta / input.baselineValue) * 100, 1) : null,
    sampleCount: Math.max(input.sampleCount, 0),
  }
}

export function metricWorstSeverity(metrics: RegressionMetric[]): RegressionSeverity {
  let severity: RegressionSeverity = 'none'
  for (const metric of metrics) {
    if (
      metric.status === 'regressed' &&
      (SEVERITY_RANK[metric.severity] ?? 0) > (SEVERITY_RANK[severity] ?? 0)
    ) {
      severity = metric.severity
    }
  }
  return severity
}
