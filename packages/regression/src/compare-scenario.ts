import { aggregate, compareStrings, findingCounts, perSampleValues, countPerSample, queryDurationValues, sideSummary, spanKeySet, traceSpanDurationValues, type ScenarioComparisonInput } from './compare-aggregate.js'
import type { RegressionSeverity, RegressionStatus } from './constants.js'
import {
  durationMetric,
  median,
  countMetric,
  metricWorstSeverity,
} from './compare-metrics.js'
import type {
  RegressionMetric,
  ScenarioComparison,
} from './schema.js'

export function compareScenario(input: ScenarioComparisonInput): ScenarioComparison {
  const baseline = aggregate(input.baseline)
  const candidate = aggregate(input.candidate)
  const scenarioId =
    input.baseline?.identity.id ?? input.candidate?.identity.id ?? 'scn-0000000000000000'
  const identity = input.candidate?.identity ?? input.baseline?.identity
  const reasons: string[] = []
  const metrics: RegressionMetric[] = []
  const forceInconclusive: string[] = []

  if (!input.environmentCompatible && !input.environmentIgnored) {
    forceInconclusive.push('environment-mismatch')
  }
  if (!input.diagnosticsCompatible) {
    forceInconclusive.push('diagnostics-rule-set-mismatch')
  }
  if (input.candidateStatus !== 'completed') {
    forceInconclusive.push(`candidate-run-${input.candidateStatus}`)
  }
  if (!input.baseline) {
    forceInconclusive.push('no-baseline-scenario')
  }
  if (!input.candidate) {
    forceInconclusive.push('scenario-missing-from-candidate')
  }
  if (baseline.incomplete.length > 0) {
    forceInconclusive.push(
      `baseline-incomplete-samples:${baseline.incomplete.length}`,
    )
  }
  if (candidate.incomplete.length > 0) {
    forceInconclusive.push(
      `candidate-incomplete-samples:${candidate.incomplete.length}`,
    )
  }
  if (baseline.verified.length < input.options.minSamples) {
    forceInconclusive.push(
      `baseline-insufficient-samples:${baseline.verified.length}<${input.options.minSamples}`,
    )
  }
  if (candidate.verified.length < input.options.minSamples) {
    forceInconclusive.push(
      `candidate-insufficient-samples:${candidate.verified.length}<${input.options.minSamples}`,
    )
  }
  if (baseline.variableTraceShape) forceInconclusive.push('baseline-variable-trace-shape')
  if (candidate.variableTraceShape) forceInconclusive.push('candidate-variable-trace-shape')

  const baselineKeys = [...baseline.traceKeys].sort(compareStrings)
  const candidateKeys = [...candidate.traceKeys].sort(compareStrings)
  if (baselineKeys.join('\u0000') !== candidateKeys.join('\u0000')) {
    const missing = baselineKeys.filter((key) => !candidate.traceKeys.has(key))
    const added = candidateKeys.filter((key) => !baseline.traceKeys.has(key))
    if (missing.length > 0) reasons.push(`baseline-trace-missing-from-candidate:${missing.length}`)
    if (added.length > 0) reasons.push(`candidate-trace-not-in-baseline:${added.length}`)
  }

  if (forceInconclusive.length === 0) {
    const baselineSpanCounts = countPerSample(baseline, null, (traces) =>
      traces.reduce((sum, trace) => sum + trace.spanCount, 0),
    )
    const candidateSpanCounts = countPerSample(candidate, null, (traces) =>
      traces.reduce((sum, trace) => sum + trace.spanCount, 0),
    )
    const baselineQueryCounts = countPerSample(baseline, null, (traces) =>
      traces.reduce((sum, trace) => sum + trace.databaseQueryCount, 0),
    )
    const candidateQueryCounts = countPerSample(candidate, null, (traces) =>
      traces.reduce((sum, trace) => sum + trace.databaseQueryCount, 0),
    )
    const baselineErrorCounts = countPerSample(baseline, null, (traces) =>
      traces.reduce((sum, trace) => sum + trace.errorCount, 0),
    )
    const candidateErrorCounts = countPerSample(candidate, null, (traces) =>
      traces.reduce((sum, trace) => sum + trace.errorCount, 0),
    )
    const scenarioSampleCount = Math.min(
      baseline.verified.length,
      candidate.verified.length,
    )
    metrics.push(
      durationMetric({
        key: 'scenario:duration',
        label: 'Scenario request duration',
        baselineValues: perSampleValues(baseline, null, (traces) =>
          traces.map((trace) => trace.durationMs),
        ),
        candidateValues: perSampleValues(candidate, null, (traces) =>
          traces.map((trace) => trace.durationMs),
        ),
        minSamples: input.options.minSamples,
        options: input.options,
      }),
      countMetric({
        key: 'scenario:spans',
        label: 'Spans per sample',
        kind: 'count',
        baselineValue: median(baselineSpanCounts) ?? 0,
        candidateValue: median(candidateSpanCounts) ?? 0,
        sampleCount: Math.min(baselineSpanCounts.length, candidateSpanCounts.length),
        options: input.options,
      }),
      countMetric({
        key: 'scenario:queries',
        label: 'Queries per sample',
        kind: 'count',
        baselineValue: median(baselineQueryCounts) ?? 0,
        candidateValue: median(candidateQueryCounts) ?? 0,
        sampleCount: Math.min(baselineQueryCounts.length, candidateQueryCounts.length),
        options: input.options,
      }),
      countMetric({
        key: 'scenario:errors',
        label: 'Errors per sample',
        kind: 'error',
        baselineValue: median(baselineErrorCounts) ?? 0,
        candidateValue: median(candidateErrorCounts) ?? 0,
        sampleCount: Math.min(baselineErrorCounts.length, candidateErrorCounts.length),
        options: input.options,
      }),
      countMetric({
        key: 'scenario:failed-tests',
        label: 'Failed samples',
        kind: 'test-status',
        baselineValue: baseline.verified.filter((sample) =>
          ['failed', 'timedOut', 'interrupted'].includes(sample.status),
        ).length,
        candidateValue: candidate.verified.filter((sample) =>
          ['failed', 'timedOut', 'interrupted'].includes(sample.status),
        ).length,
        sampleCount: scenarioSampleCount,
        options: input.options,
      }),
    )

    for (const traceKey of baselineKeys.filter((key) => candidate.traceKeys.has(key)).slice(0, 50)) {
      const baselineTraceQueries = countPerSample(baseline, traceKey, (traces) =>
        traces.reduce((sum, trace) => sum + trace.databaseQueryCount, 0),
      )
      const candidateTraceQueries = countPerSample(candidate, traceKey, (traces) =>
        traces.reduce((sum, trace) => sum + trace.databaseQueryCount, 0),
      )
      metrics.push(
        durationMetric({
          key: `trace:${traceKey}:duration`,
          label: `Trace duration: ${traceKey}`,
          baselineValues: perSampleValues(baseline, traceKey, (traces) =>
            traces.map((trace) => trace.durationMs),
          ),
          candidateValues: perSampleValues(candidate, traceKey, (traces) =>
            traces.map((trace) => trace.durationMs),
          ),
          minSamples: input.options.minSamples,
          options: input.options,
        }),
        countMetric({
          key: `trace:${traceKey}:queries`,
          label: `Queries: ${traceKey}`,
          kind: 'count',
          baselineValue: median(baselineTraceQueries) ?? 0,
          candidateValue: median(candidateTraceQueries) ?? 0,
          sampleCount: Math.min(baselineTraceQueries.length, candidateTraceQueries.length),
          options: input.options,
        }),
      )

      const baselineTraces = baseline.tracesByKey.get(traceKey) ?? []
      const candidateTraces = candidate.tracesByKey.get(traceKey) ?? []
      const baselineSpanKeys = spanKeySet(baselineTraces)
      const candidateSpanKeys = spanKeySet(candidateTraces)
      const spanKeys = [...baselineSpanKeys].sort(compareStrings)
      const missingSpans = spanKeys.filter((key) => !candidateSpanKeys.has(key))
      const addedSpans = [...candidateSpanKeys]
        .filter((key) => !baselineSpanKeys.has(key))
        .sort(compareStrings)
      if (missingSpans.length > 0 || addedSpans.length > 0) {
        reasons.push(
          `span-shape-changed:${traceKey}:${missingSpans.length} missing, ${addedSpans.length} added`,
        )
      }
      for (const spanKey of spanKeys.filter((key) => candidateSpanKeys.has(key)).slice(0, 200)) {
        metrics.push(
          durationMetric({
            key: `span:${traceKey}:${spanKey}`,
            label: `Span: ${spanKey}`,
            baselineValues: traceSpanDurationValues(baseline, traceKey, spanKey),
            candidateValues: traceSpanDurationValues(candidate, traceKey, spanKey),
            minSamples: input.options.minSamples,
            options: input.options,
          }),
        )
      }

      const queryKeys = new Set(
        [...baselineTraces, ...candidateTraces].flatMap((trace) =>
          trace.queries.map((query) => query.key),
        ),
      )
      for (const queryKey of [...queryKeys].sort(compareStrings).slice(0, 100)) {
        const baselineDurations = queryDurationValues(baseline, traceKey, queryKey)
        const candidateDurations = queryDurationValues(candidate, traceKey, queryKey)
        metrics.push(
          {
            ...durationMetric({
              key: `query-duration:${traceKey}:${queryKey}`,
              label: `Query duration: ${queryKey.slice(0, 120)}`,
              baselineValues: baselineDurations.values,
              candidateValues: candidateDurations.values,
              baselineNulls: baselineDurations.nulls,
              candidateNulls: candidateDurations.nulls,
              minSamples: input.options.minSamples,
              options: input.options,
            }),
            queryFingerprint: queryKey,
          },
        )
      }
    }

    const baselineFindings = findingCounts(baseline)
    const candidateFindings = findingCounts(candidate)
    const verifiedSampleCount = Math.min(baseline.verified.length, candidate.verified.length)
    const findingKeys = [...new Set([...baselineFindings.keys(), ...candidateFindings.keys()])].sort(
      compareStrings,
    )
    for (const key of findingKeys.slice(0, 100)) {
      const finding =
        baseline.findings.get(key) ?? candidate.findings.get(key)
      metrics.push(
        countMetric({
          key: `finding:${key}`,
          label: `Diagnostic finding: ${finding?.ruleId ?? key}`,
          kind: 'finding',
          baselineValue: baselineFindings.get(key) ?? 0,
          candidateValue: candidateFindings.get(key) ?? 0,
          sampleCount: verifiedSampleCount,
          options: input.options,
        }),
      )
    }
  }

  const regressed = metrics.filter((metric) => metric.status === 'regressed')
  const improved = metrics.filter((metric) => metric.status === 'improved')
  const inconclusiveMetrics = metrics.filter((metric) => metric.status === 'inconclusive')
  const blockingInconclusive = inconclusiveMetrics.filter(
    (metric) => metric.unmeasured !== true,
  )
  const structuralChange = reasons.length > 0

  let status: RegressionStatus
  let severity: RegressionSeverity = 'none'
  if (forceInconclusive.length > 0) {
    status = 'inconclusive'
    reasons.unshift(...forceInconclusive)
  } else if (regressed.length > 0) {
    status = 'regressed'
    severity = metricWorstSeverity(regressed)
  } else if (
    structuralChange ||
    (blockingInconclusive.length > 0 && improved.length === 0)
  ) {
    status = 'inconclusive'
  } else if (improved.length > 0) {
    status = 'improved'
  } else {
    status = 'unchanged'
  }

  return {
    scenarioId,
    title: identity?.title ?? 'Unknown scenario',
    file: identity?.file ?? 'unknown.spec.ts',
    project: identity?.project ?? 'default',
    status,
    severity,
    reasons: [...new Set(reasons)].slice(0, 50),
    metrics: metrics.slice(0, 1_000),
    baseline: sideSummary(baseline),
    candidate: sideSummary(candidate),
  }
}
