import {
  fingerprint,
  type DiagnosticFinding,
  type DiagnosticMeasurement,
  type DiagnosticSpanCategory,
} from '@stacknext/core'
import {
  safeSpanName,
  spanThresholdMs,
} from './classify.js'
import {
  diagnosticFindingId,
} from './fingerprints.js'
import {
  contributorForNode,
  contributorsForTrace,
  isRequestRootNode,
  maxValue,
  median,
  minValue,
  roundMs,
  spanEvidenceForNode,
  type DiagnosticTraceModel,
  type TraceSpanNode,
} from './trace.js'
import {
  RULE_VERSION,
  SAMPLE_LIMITATION,
  TRACE_EVIDENCE_LIMIT,
  SPAN_EVIDENCE_LIMIT,
  QUERY_EVIDENCE_LIMIT,
  ruleSummary,
  shortText,
  uniqueStrings,
  methodFromRequest,
  routeGroups,
  limitTraceIds,
  traceOccurrence,
  boundedContributors,
  queryEvidence,
  measuredDuration,
} from './rules-shared.js'
import type {
  RuleContext,
} from './rules-shared.js'
export function slowRequestFindings(context: RuleContext): DiagnosticFinding[] {
  const rule = ruleSummary('slow-request')
  const findings: DiagnosticFinding[] = []
  for (const group of routeGroups(context.index.requestTraces)) {
    const measured = group.traces.filter(
      (trace) =>
        trace.requestDurationMs !== null && trace.requestDurationMs >= context.slowRequestMs,
    )
    if (measured.length === 0) continue
    measured.sort(
      (a, b) =>
        (b.requestDurationMs ?? 0) - (a.requestDurationMs ?? 0) ||
        b.startTime - a.startTime ||
        a.traceId.localeCompare(b.traceId),
    )
    const representative = measured[0]!
    const contributors = contributorsForTrace(representative, 5)
    const dominant = contributors[0] ?? null
    const durations = measured.map((trace) => trace.requestDurationMs ?? 0)
    const slowMedian = median(durations)
    const slowMaximum = maxValue(durations)
    const slowMinimum = minValue(durations)
    const findingFingerprint = fingerprint([rule.id, group.method ?? '', group.route ?? ''])
    const routeLabel = group.key
    const dominantText = dominant
      ? `${safeSpanName(dominant.span.nextSpanName ?? dominant.span.name)} (${roundMs(dominant.selfMs)} ms self time, ${dominant.phase})`
      : 'no measured child span with self time'
    findings.push({
      id: diagnosticFindingId(rule.id, findingFingerprint, group.key),
      ruleId: rule.id,
      ruleVersion: RULE_VERSION,
      category: rule.category,
      severity: rule.severity,
      status: 'observed',
      title: `Slow requests: ${routeLabel}`,
      summary: `${measured.length} of ${group.traces.length} ${routeLabel} requests exceeded the ${context.slowRequestMs} ms request threshold${slowMedian === null ? '' : ` (median ${roundMs(slowMedian)} ms)`}.`,
      detail: `Request duration is measured from the request root${representative.root ? ` (${safeSpanName(representative.root.span.nextSpanName ?? representative.root.span.name)})` : ''}. In the slowest trace ${representative.traceId}, the largest self-time contributor is ${dominantText}. Self time subtracts the union of direct child span intervals, so it is an attribution aid rather than proof of the cause.`,
      route: group.route,
      method: group.method,
      traceIds: limitTraceIds(measured.map((trace) => trace.traceId)),
      affectedTraceCount: measured.length,
      firstSeen: Math.min(...measured.map((trace) => trace.request?.timestamp ?? trace.startTime)),
      lastSeen: Math.max(...measured.map((trace) => trace.request?.timestamp ?? trace.startTime)),
      fingerprint: findingFingerprint,
      evidence: {
        traceIds: limitTraceIds(measured.map((trace) => trace.traceId)),
        spans: representative
          ? [
              ...(representative.root ? [spanEvidenceForNode(representative.root)] : []),
              ...contributors.map(spanEvidenceForNode),
            ]
              .filter(
                (span, index, list) =>
                  list.findIndex((entry) => entry.spanId === span.spanId) === index,
              )
              .slice(0, SPAN_EVIDENCE_LIMIT)
          : [],
        queries: [],
        errors: [],
        contributors: boundedContributors(contributors.map(contributorForNode)),
        traces: measured.slice(0, TRACE_EVIDENCE_LIMIT).map((trace) =>
          traceOccurrence(trace, 1, {
            durationMs: trace.requestDurationMs,
            contributor: contributorsForTrace(trace, 1)[0]?.span.nextSpanName ??
              contributorsForTrace(trace, 1)[0]?.span.name ??
              null,
          }),
        ),
        measurements: [
          { label: 'slow requests', value: measured.length },
          { label: 'requests on route', value: group.traces.length },
          {
            label: 'slow request rate',
            value: Math.round((measured.length / Math.max(1, group.traces.length)) * 1000) / 10,
            unit: '%',
          },
          { label: 'threshold', value: context.slowRequestMs, unit: 'ms' },
          ...(slowMedian === null
            ? []
            : [{ label: 'median slow duration', value: roundMs(slowMedian), unit: 'ms' }]),
          ...(slowMinimum === null
            ? []
            : [{ label: 'minimum slow duration', value: roundMs(slowMinimum), unit: 'ms' }]),
          ...(slowMaximum === null
            ? []
            : [{ label: 'maximum duration', value: roundMs(slowMaximum), unit: 'ms' }]),
          {
            label: 'dominant contributor',
            value: dominant ? safeSpanName(dominant.span.nextSpanName ?? dominant.span.name) : null,
          },
        ] satisfies DiagnosticMeasurement[],
      },
      verification: [
        'Reproduce the request under the same conditions and confirm the duration is measured, not estimated.',
        'Inspect the dominant self-time contributor and its Next.js phase before changing code.',
        'Check cold starts, route-module loading, queueing and database latency separately.',
      ],
      limitations: [
        SAMPLE_LIMITATION,
        'A threshold crossing is evidence of slow work, not proof of the cause.',
        'Self time is approximate when clocks disagree or child spans overlap the parent interval.',
        'Cold-start and route-module loading can dominate the first request for a route.',
      ],
    })
  }
  return findings
}

export function slowSpanFindings(context: RuleContext): DiagnosticFinding[] {
  const rule = ruleSummary('slow-span')
  interface SpanGroup {
    key: string
    routeKey: string
    route: string | null
    category: DiagnosticSpanCategory
    label: string
    nextSpanType: string | null
    threshold: number
    byTrace: Map<string, TraceSpanNode[]>
  }

  const groups = new Map<string, SpanGroup>()
  for (const trace of context.index.requestTraces) {
    if (
      trace.requestDurationMs !== null &&
      trace.requestDurationMs >= context.slowRequestMs
    ) {
      continue
    }
    for (const node of trace.nodes) {
      if (!node.attributed || isRequestRootNode(node)) continue
      if (!Number.isFinite(node.selfMs) || node.selfMs <= 0) continue
      const category = node.category
      const threshold = spanThresholdMs(category, context.config)
      if (node.selfMs < threshold) continue
      const routeKey = trace.routeKey ?? methodFromRequest(trace) ?? 'unknown-route'
      const label = safeSpanName(node.span.nextSpanName ?? node.span.name)
      const nextSpanType = node.span.nextSpanType ?? null
      const key = `${routeKey}\u0000${category}\u0000${label}\u0000${nextSpanType ?? ''}`
      const existing = groups.get(key)
      if (existing) {
        const nodes = existing.byTrace.get(trace.traceId)
        if (nodes) nodes.push(node)
        else existing.byTrace.set(trace.traceId, [node])
      } else {
        groups.set(key, {
          key,
          routeKey,
          route: trace.route,
          category,
          label,
          nextSpanType,
          threshold,
          byTrace: new Map([[trace.traceId, [node]]]),
        })
      }
    }
  }

  const findings: DiagnosticFinding[] = []
  for (const group of groups.values()) {
    const matching: Array<{ trace: DiagnosticTraceModel; nodes: TraceSpanNode[] }> = []
    for (const [traceId, nodes] of group.byTrace.entries()) {
      const trace = context.index.traces.get(traceId)
      if (!trace) continue
      matching.push({
        trace,
        nodes: [...nodes].sort(
          (a, b) =>
            b.selfMs - a.selfMs ||
            a.span.startTime - b.span.startTime ||
            a.span.spanId.localeCompare(b.span.spanId),
        ),
      })
    }
    if (matching.length === 0) continue
    matching.sort(
      (a, b) =>
        (b.nodes[0]?.selfMs ?? 0) - (a.nodes[0]?.selfMs ?? 0) ||
        b.trace.startTime - a.trace.startTime ||
        a.trace.traceId.localeCompare(b.trace.traceId),
    )
    const representative = matching[0]!
    const representativeNode = representative.nodes[0]!
    const totalOccurrences = matching.reduce((sum, entry) => sum + entry.nodes.length, 0)
    const bestSelfMs = representativeNode.selfMs
    const methods = uniqueStrings(
      matching.map((entry) => methodFromRequest(entry.trace)),
    )
    const method = methods.length === 1 ? methods[0] ?? null : null
    const measuredQueries = measuredDuration(
      representative.nodes.flatMap((node) =>
        context.snapshot.databaseQueries.filter(
          (query) => query.spanId === node.span.spanId && query.traceId === node.span.traceId,
        ),
      ),
    )
    const findingFingerprint = fingerprint([
      rule.id,
      group.category,
      group.label,
      group.nextSpanType ?? '',
    ])
    const phase = representativeNode.phase
    const matchingNodes = matching.flatMap((entry) => entry.nodes)
    findings.push({
      id: diagnosticFindingId(rule.id, findingFingerprint, group.routeKey),
      ruleId: rule.id,
      ruleVersion: RULE_VERSION,
      category: rule.category,
      severity: rule.severity,
      status: 'observed',
      title: `Slow ${group.category} operation: ${shortText(group.label, 120)}`,
      summary: `${shortText(group.label, 120)} used ${roundMs(bestSelfMs)} ms of self time across ${matching.length} trace${matching.length === 1 ? '' : 's'} on ${group.routeKey}, above the ${group.threshold} ms ${group.category} threshold.`,
      detail: `Span ${shortText(group.label, 160)} (${representativeNode.span.spanId}) has ${roundMs(representativeNode.selfMs)} ms self time in trace ${representative.trace.traceId}. Inclusive duration is ${roundMs(representativeNode.span.durationMs)} ms and the Next.js phase is ${phase}. The enclosing request was below the ${context.slowRequestMs} ms request threshold, so this operation is reported separately.${measuredQueries === null ? '' : ` Associated database queries measured ${roundMs(measuredQueries)} ms in total.`}`,
      route: group.route,
      method,
      traceIds: limitTraceIds(matching.map((entry) => entry.trace.traceId)),
      affectedTraceCount: matching.length,
      firstSeen: Math.min(...matchingNodes.map((node) => node.span.startTime)),
      lastSeen: Math.max(...matchingNodes.map((node) => node.span.startTime)),
      fingerprint: findingFingerprint,
      evidence: {
        traceIds: limitTraceIds(matching.map((entry) => entry.trace.traceId)),
        spans: matching.map((entry) => entry.nodes[0]!)
          .slice(0, SPAN_EVIDENCE_LIMIT)
          .map(spanEvidenceForNode),
        queries: representative.nodes
          .flatMap((node) =>
            context.snapshot.databaseQueries.filter(
              (query) => query.spanId === node.span.spanId && query.traceId === node.span.traceId,
            ),
          )
          .slice(0, QUERY_EVIDENCE_LIMIT)
          .map(queryEvidence),
        errors: [],
        contributors: boundedContributors(
          representative.nodes.slice(0, 5).map(contributorForNode),
        ),
        traces: matching.slice(0, TRACE_EVIDENCE_LIMIT).map((entry) =>
          traceOccurrence(entry.trace, entry.nodes.length, {
            timestamp: entry.nodes[0]!.span.startTime,
            durationMs: entry.nodes.reduce((sum, node) => sum + node.selfMs, 0),
            contributor: entry.nodes[0]!.span.nextSpanName ?? entry.nodes[0]!.span.name,
          }),
        ),
        measurements: [
          { label: 'matching spans', value: totalOccurrences },
          { label: 'matching traces', value: matching.length },
          { label: 'self time', value: roundMs(bestSelfMs), unit: 'ms' },
          {
            label: 'inclusive duration',
            value: roundMs(representativeNode.span.durationMs),
            unit: 'ms',
          },
          { label: 'threshold', value: group.threshold, unit: 'ms' },
          { label: 'span category', value: group.category },
          { label: 'next phase', value: phase },
          ...(group.nextSpanType
            ? [{ label: 'Next.js span type', value: group.nextSpanType }]
            : []),
          ...(measuredQueries === null
            ? []
            : [
                {
                  label: 'associated query duration',
                  value: roundMs(measuredQueries),
                  unit: 'ms',
                },
              ]),
        ] satisfies DiagnosticMeasurement[],
      },
      verification: [
        'Confirm the self time was measured rather than inferred from the inclusive duration.',
        'Check the span phase and whether child spans, queueing or cold starts explain the time.',
        'Reproduce under the same conditions before changing code or infrastructure.',
      ],
      limitations: [
        SAMPLE_LIMITATION,
        'Self time is approximate when clocks disagree or child spans overlap the parent interval.',
        'Slow-span findings are suppressed for requests already reported as slow requests.',
        'A threshold crossing is evidence of slow work, not proof of the cause.',
      ],
    })
  }
  return findings
}
