import {
  fingerprint,
  redactText,
  stripUrlQueryInText,
  type DiagnosticFinding,
  type DiagnosticMeasurement,
  type DiagnosticTraceOccurrence,
  type ErrorListItem,
  type StackNextError,
} from '@stacknext/core'
import {
  safeSpanName,
} from './classify.js'
import {
  diagnosticErrorFingerprint,
  diagnosticFindingId,
  errorOperationCategory,
  isControlFlowError,
} from './fingerprints.js'
import {
  contributorForNode,
  contributorsForTrace,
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
  ERROR_EVIDENCE_LIMIT,
  ruleSummary,
  formatTimestamp,
  shortText,
  sanitizedText,
  canonicalRoute,
  stringAttribute,
  uniqueStrings,
  commonString,
  methodFromRequest,
  routeGroups,
  limitTraceIds,
  traceOccurrence,
  boundedContributors,
  errorEvidence,
} from './rules-shared.js'
import type {
  RuleContext,
} from './rules-shared.js'
export function errorFindings(context: RuleContext): DiagnosticFinding[] {
  const rule = ruleSummary('error-fingerprint')
  interface ErrorEntry {
    error: ErrorListItem
    trace: DiagnosticTraceModel | null
    deepest: TraceSpanNode | null
    route: string | null
    method: string | null
    errorFingerprint: string
  }

  const entries: ErrorEntry[] = []
  for (const error of context.snapshot.errors) {
    if (isControlFlowError(error)) continue
    const traceId = error.resolvedTraceId ?? error.traceId ?? null
    const trace = traceId ? context.index.traces.get(traceId) ?? null : null
    const route =
      canonicalRoute(error.route ?? error.requestPath) ?? trace?.route ?? null
    const method =
      error.method ?? (trace ? methodFromRequest(trace) : null) ?? null
    entries.push({
      error,
      trace,
      deepest: trace?.deepestErrorSpan ?? null,
      route,
      method,
      errorFingerprint: diagnosticErrorFingerprint(error),
    })
  }
  if (entries.length === 0) return []

  const groups = new Map<string, ErrorEntry[]>()
  for (const entry of entries) {
    const key = context.config.errorGrouping
      ? `${entry.route ?? ''}\u0000${entry.errorFingerprint}`
      : entry.error.id
    const existing = groups.get(key)
    if (existing) existing.push(entry)
    else groups.set(key, [entry])
  }

  const findings: DiagnosticFinding[] = []
  for (const groupEntries of groups.values()) {
    const sorted = [...groupEntries].sort(
      (a, b) =>
        a.error.timestamp - b.error.timestamp || a.error.id.localeCompare(b.error.id),
    )
    const latest = sorted[sorted.length - 1]!
    const route = commonString(sorted.map((entry) => entry.route))
    const method = commonString(sorted.map((entry) => entry.method))
    const traceIds = limitTraceIds(
      sorted.map((entry) => entry.error.resolvedTraceId ?? entry.error.traceId ?? null),
    )
    const affectedTraceCount = uniqueStrings(
      sorted.map((entry) => entry.error.resolvedTraceId ?? entry.error.traceId ?? null),
    ).length
    const deepestSpans = sorted
      .map((entry) => entry.deepest)
      .filter((node): node is TraceSpanNode => node !== null)
      .slice(0, 5)
    const traceForContributors = latest.trace
    const operation = errorOperationCategory(latest.error)
    const safeName = shortText(
      stripUrlQueryInText(redactText(latest.error.name, 200)),
      120,
    )
    const groupFingerprint = diagnosticErrorFingerprint(latest.error)
    const findingFingerprint = context.config.errorGrouping
      ? fingerprint([rule.id, route ?? '', groupFingerprint])
      : fingerprint([rule.id, latest.error.id])
    const repeated = sorted.length >= context.config.errorGroupMin
    const routeLabel = route ?? 'an unknown route'
    const firstSeen = Math.min(...sorted.map((entry) => entry.error.timestamp))
    const lastSeen = latest.error.timestamp
    const statusCode = traceForContributors?.statusCode ?? null
    const revalidateReason = sanitizedText(
      stringAttribute(latest.error.attributes, 'next.revalidate_reason', 'revalidateReason'),
      100,
    )
    const digest = sanitizedText(latest.error.digest, 1_000)
    const nextContext = [
      latest.error.routeType ? `routeType=${latest.error.routeType}` : null,
      latest.error.renderType ? `renderType=${latest.error.renderType}` : null,
      latest.error.renderSource ? `renderSource=${latest.error.renderSource}` : null,
      latest.error.routerKind ? `routerKind=${latest.error.routerKind}` : null,
      revalidateReason ? `revalidateReason=${revalidateReason}` : null,
      digest ? `digest=${digest}` : null,
    ]
      .filter((entry): entry is string => Boolean(entry))
      .join(', ')
    const deepestText = latest.deepest
      ? ` The deepest error span is ${safeSpanName(latest.deepest.span.nextSpanName ?? latest.deepest.span.name)} (${roundMs(latest.deepest.selfMs)} ms self time, ${latest.deepest.phase}).`
      : ' No error span was found in the correlated trace.'
    const traceEvidenceById = new Map<
      string,
      { trace: DiagnosticTraceModel | null; timestamp: number; count: number }
    >()
    for (const entry of sorted) {
      const traceId = entry.error.resolvedTraceId ?? entry.error.traceId ?? null
      if (!traceId) continue
      const existing = traceEvidenceById.get(traceId)
      if (existing) existing.count += 1
      if (!existing || entry.error.timestamp > existing.timestamp) {
        traceEvidenceById.set(traceId, {
          trace: entry.trace,
          timestamp: entry.error.timestamp,
          count: existing?.count ?? 1,
        })
      }
    }
    const errorTraces: DiagnosticTraceOccurrence[] = [...traceEvidenceById.entries()]
      .sort((a, b) => a[1].timestamp - b[1].timestamp || a[0].localeCompare(b[0]))
      .slice(-TRACE_EVIDENCE_LIMIT)
      .map(([traceId, entry]) =>
        entry.trace
          ? traceOccurrence(entry.trace, entry.count, { timestamp: entry.timestamp })
          : { traceId, timestamp: entry.timestamp, occurrences: entry.count },
      )
    findings.push({
      id: diagnosticFindingId(rule.id, findingFingerprint),
      ruleId: rule.id,
      ruleVersion: RULE_VERSION,
      category: rule.category,
      severity: rule.severity,
      status: 'observed',
      title: repeated
        ? `Repeated request error: ${safeName}`
        : `Request error: ${safeName}`,
      summary: repeated
        ? `${sorted.length} occurrences across ${affectedTraceCount} trace${affectedTraceCount === 1 ? '' : 's'} on ${routeLabel} share a route-aware error signature.`
        : `${sorted.length} occurrence${sorted.length === 1 ? '' : 's'} on ${routeLabel} at ${formatTimestamp(latest.error.timestamp)}.`,
      detail: `The latest occurrence is ${latest.error.id} at ${formatTimestamp(latest.error.timestamp)}. Grouping uses the normalized error name, message, stack shape and operation category (${operation}); grouping is heuristic and does not establish a root cause.${nextContext ? ` Next.js context: ${nextContext}.` : ''}${deepestText}${statusCode === null ? '' : ` The correlated request returned ${statusCode}.`}`,
      route,
      method,
      traceIds,
      affectedTraceCount,
      firstSeen,
      lastSeen,
      fingerprint: findingFingerprint,
      evidence: {
        traceIds,
        spans: deepestSpans.map(spanEvidenceForNode),
        queries: [],
        errors: sorted
          .slice(-ERROR_EVIDENCE_LIMIT)
          .reverse()
          .map((entry) =>
            errorEvidence(
              entry.error,
              groupFingerprint,
              entry.trace,
              entry.deepest,
              context.config.sourceHints === true,
            ),
          ),
        contributors: traceForContributors
          ? boundedContributors(
              contributorsForTrace(traceForContributors, 5).map(contributorForNode),
            )
          : [],
        traces: errorTraces,
        measurements: [
          { label: 'occurrences', value: sorted.length },
          { label: 'traces', value: affectedTraceCount },
          { label: 'repeated threshold', value: context.config.errorGroupMin },
          { label: 'grouped', value: context.config.errorGrouping },
          { label: 'operation category', value: operation },
          { label: 'latest error id', value: latest.error.id },
          { label: 'route type', value: latest.error.routeType ?? null },
          { label: 'render type', value: latest.error.renderType ?? null },
          { label: 'status code', value: statusCode },
        ] satisfies DiagnosticMeasurement[],
      },
      verification: [
        'Confirm the grouped occurrences share the same code path and failure mode.',
        'Inspect the latest trace and error record before changing code.',
        'After a fix, verify the group stops growing in a fresh sample window.',
      ],
      limitations: [
        SAMPLE_LIMITATION,
        'Grouping is heuristic; different root causes can share a normalized message or stack shape.',
        'Redaction and truncation can reduce the specificity of error signatures.',
        'Next.js not-found and redirect control-flow errors are excluded from this rule.',
      ],
    })
  }
  return findings
}

export function serverErrorFindings(context: RuleContext): DiagnosticFinding[] {
  const rule = ruleSummary('server-error-response')
  const errorsByTrace = new Map<string, StackNextError[]>()
  for (const error of context.snapshot.errors) {
    if (isControlFlowError(error)) continue
    const traceId = error.resolvedTraceId ?? error.traceId ?? null
    if (!traceId) continue
    const existing = errorsByTrace.get(traceId)
    if (existing) existing.push(error)
    else errorsByTrace.set(traceId, [error])
  }

  interface ServerErrorGroup {
    key: string
    routeKey: string
    route: string | null
    method: string | null
    statusCode: number
    traces: DiagnosticTraceModel[]
  }

  const groups = new Map<string, ServerErrorGroup>()
  for (const group of routeGroups(context.index.requestTraces)) {
    for (const trace of group.traces) {
      const statusCode = trace.statusCode
      if (statusCode === null || statusCode < 500 || statusCode > 599) continue
      if ((errorsByTrace.get(trace.traceId)?.length ?? 0) > 0) continue
      const key = `${group.key}\u0000${statusCode}`
      const existing = groups.get(key)
      if (existing) existing.traces.push(trace)
      else {
        groups.set(key, {
          key,
          routeKey: group.key,
          route: group.route,
          method: group.method,
          statusCode,
          traces: [trace],
        })
      }
    }
  }

  const findings: DiagnosticFinding[] = []
  for (const group of groups.values()) {
    const routeTraces =
      context.index.requestTraces.filter(
        (trace) =>
          (trace.routeKey ?? methodFromRequest(trace) ?? 'unknown-route') === group.routeKey,
      )
    group.traces.sort(
      (a, b) => a.startTime - b.startTime || a.traceId.localeCompare(b.traceId),
    )
    const representative = group.traces[group.traces.length - 1]!
    const contributors = contributorsForTrace(representative, 5)
    const representativeSpans = [
      ...(representative.root ? [representative.root] : []),
      ...contributors,
    ]
      .filter(
        (node, index, list) =>
          list.findIndex((entry) => entry.span.spanId === node.span.spanId) === index,
      )
      .slice(0, SPAN_EVIDENCE_LIMIT)
    const findingFingerprint = fingerprint([
      rule.id,
      group.method ?? '',
      group.route ?? '',
      String(group.statusCode),
    ])
    const routeLabel = group.routeKey
    findings.push({
      id: diagnosticFindingId(rule.id, findingFingerprint, group.routeKey),
      ruleId: rule.id,
      ruleVersion: RULE_VERSION,
      category: rule.category,
      severity: rule.severity,
      status: 'observed',
      title: `Server error responses: ${routeLabel} returned ${group.statusCode}`,
      summary: `${group.traces.length} of ${routeTraces.length} ${routeLabel} requests returned ${group.statusCode} without a correlated error record.`,
      detail: `The request root reported HTTP ${group.statusCode}, but no non-control-flow error record was correlated with ${group.traces.length === 1 ? 'the trace' : 'these traces'}. The status is observed; the cause is unknown. The application may have returned the status without throwing, or the error hook may not have run.`,
      route: group.route,
      method: group.method,
      traceIds: limitTraceIds(group.traces.map((trace) => trace.traceId)),
      affectedTraceCount: group.traces.length,
      firstSeen: Math.min(...group.traces.map((trace) => trace.request?.timestamp ?? trace.startTime)),
      lastSeen: Math.max(...group.traces.map((trace) => trace.request?.timestamp ?? trace.startTime)),
      fingerprint: findingFingerprint,
      evidence: {
        traceIds: limitTraceIds(group.traces.map((trace) => trace.traceId)),
        spans: representativeSpans.map(spanEvidenceForNode),
        queries: [],
        errors: [],
        contributors: boundedContributors(contributors.map(contributorForNode)),
        traces: group.traces.slice(-TRACE_EVIDENCE_LIMIT).map((trace) =>
          traceOccurrence(trace, 1, {
            durationMs: trace.requestDurationMs,
            contributor: contributorsForTrace(trace, 1)[0]?.span.nextSpanName ??
              contributorsForTrace(trace, 1)[0]?.span.name ??
              null,
          }),
        ),
        measurements: [
          { label: 'server error responses', value: group.traces.length },
          { label: 'requests on route', value: routeTraces.length },
          {
            label: 'response rate',
            value: Math.round((group.traces.length / Math.max(1, routeTraces.length)) * 1000) / 10,
            unit: '%',
          },
          { label: 'status code', value: group.statusCode },
          { label: 'correlated error records', value: 0 },
        ] satisfies DiagnosticMeasurement[],
      },
      verification: [
        'Inspect the request trace and response status before changing code.',
        'Check whether the route intentionally returns this status without throwing.',
        'Verify the error hook runs for the same route in a fresh reproduction.',
      ],
      limitations: [
        SAMPLE_LIMITATION,
        'Only the response status is observed; StackNext does not capture response bodies or headers.',
        'A missing error record can mean the app did not throw, the error hook did not run, or the record aged out.',
        'Request-level rules only analyze traces with a captured request root.',
      ],
    })
  }
  return findings
}
