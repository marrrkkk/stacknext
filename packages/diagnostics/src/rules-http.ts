import {
  fingerprint,
  type DiagnosticFinding,
  type DiagnosticMeasurement,
} from '@stacknext/core'
import {
  spanHttpEndpoint,
  spanHttpMethod,
} from './classify.js'
import {
  diagnosticFindingId,
} from './fingerprints.js'
import {
  contributorForNode,
  spanEvidenceForNode,
  type DiagnosticTraceModel,
  type TraceSpanNode,
} from './trace.js'
import {
  RULE_VERSION,
  SAMPLE_LIMITATION,
  REQUEST_ROOT_LIMITATION,
  TRACE_EVIDENCE_LIMIT,
  SPAN_EVIDENCE_LIMIT,
  ruleSummary,
  shortText,
  stringAttribute,
  uniqueStrings,
  methodFromRequest,
  limitTraceIds,
  traceOccurrence,
  boundedContributors,
} from './rules-shared.js'
import type {
  RuleContext,
} from './rules-shared.js'
export function repeatedHttpFindings(context: RuleContext): DiagnosticFinding[] {
  const rule = ruleSummary('repeated-external-http')
  interface HttpGroup {
    key: string
    routeKey: string
    route: string | null
    method: string
    endpoint: string
    byTrace: Map<string, TraceSpanNode[]>
  }

  const groups = new Map<string, HttpGroup>()
  for (const trace of context.index.requestTraces) {
    for (const node of trace.nodes) {
      if (!node.attributed) continue
      if (node.category !== 'http') continue
      const endpoint = spanHttpEndpoint(node.span)
      if (!endpoint) continue
      const httpMethod = spanHttpMethod(node.span) ?? 'UNKNOWN'
      const routeKey = trace.routeKey ?? methodFromRequest(trace) ?? 'unknown-route'
      const key = `${routeKey}\u0000${httpMethod}\u0000${endpoint}`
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
          method: httpMethod,
          endpoint,
          byTrace: new Map([[trace.traceId, [node]]]),
        })
      }
    }
  }

  const findings: DiagnosticFinding[] = []
  for (const group of groups.values()) {
    const matching: Array<{ trace: DiagnosticTraceModel; nodes: TraceSpanNode[] }> = []
    for (const [traceId, nodes] of group.byTrace.entries()) {
      if (nodes.length < context.config.repeatedHttpMin) continue
      const trace = context.index.traces.get(traceId)
      if (!trace) continue
      matching.push({
        trace,
        nodes: [...nodes].sort(
          (a, b) => a.span.startTime - b.span.startTime || a.span.spanId.localeCompare(b.span.spanId),
        ),
      })
    }
    if (matching.length === 0) continue
    matching.sort(
      (a, b) =>
        b.nodes.length - a.nodes.length ||
        b.trace.startTime - a.trace.startTime ||
        a.trace.traceId.localeCompare(b.trace.traceId),
    )
    const representative = matching[0]!
    const totalCalls = matching.reduce((sum, entry) => sum + entry.nodes.length, 0)
    const requestMethods = uniqueStrings(
      matching.map((entry) => methodFromRequest(entry.trace)),
    )
    const requestMethod = requestMethods.length === 1 ? requestMethods[0] ?? null : null
    const cacheStatuses = new Map<string, number>()
    let loopbackCalls = 0
    for (const entry of matching) {
      for (const node of entry.nodes) {
        const cacheStatus =
          stringAttribute(
            node.span.attributes,
            'next.fetch.cache_status',
            'http.response.cache_status',
          ) ?? 'unknown'
        cacheStatuses.set(cacheStatus, (cacheStatuses.get(cacheStatus) ?? 0) + 1)
        if (
          group.endpoint.startsWith('127.0.0.1') ||
          group.endpoint.startsWith('localhost') ||
          group.endpoint.startsWith('[::1]')
        ) {
          loopbackCalls += 1
        }
      }
    }
    const cacheSummary = [...cacheStatuses.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([status, count]) => `${status}: ${count}`)
      .join(', ')
    const findingFingerprint = fingerprint([
      rule.id,
      requestMethod ?? '',
      group.method,
      group.endpoint,
      group.route ?? '',
    ])
    const matchingNodes = matching.flatMap((entry) => entry.nodes)
    findings.push({
      id: diagnosticFindingId(rule.id, findingFingerprint, group.routeKey),
      ruleId: rule.id,
      ruleVersion: RULE_VERSION,
      category: rule.category,
      severity: rule.severity,
      status: 'possible',
      title: `Repeated HTTP calls: ${group.method} ${shortText(group.endpoint, 140)}`,
      summary: `${totalCalls} outbound ${group.method} calls to ${shortText(group.endpoint, 180)} across ${matching.length} trace${matching.length === 1 ? '' : 's'} on ${group.routeKey}.`,
      detail: `The same outbound endpoint was called ${totalCalls} times from ${group.routeKey}. Observed cache statuses: ${cacheSummary}. ${loopbackCalls > 0 ? `${loopbackCalls} call${loopbackCalls === 1 ? '' : 's'} targeted a loopback host, which may be the same application. ` : ''}This may indicate missing caching or request deduplication, but repeated calls can be intentional.`,
      route: group.route,
      method: requestMethod,
      traceIds: limitTraceIds(matching.map((entry) => entry.trace.traceId)),
      affectedTraceCount: matching.length,
      firstSeen: Math.min(...matchingNodes.map((node) => node.span.startTime)),
      lastSeen: Math.max(...matchingNodes.map((node) => node.span.startTime)),
      fingerprint: findingFingerprint,
      evidence: {
        traceIds: limitTraceIds(matching.map((entry) => entry.trace.traceId)),
        spans: representative.nodes
          .slice(0, SPAN_EVIDENCE_LIMIT)
          .map(spanEvidenceForNode),
        queries: [],
        errors: [],
        contributors: boundedContributors(
          representative.nodes.slice(0, 5).map(contributorForNode),
        ),
        traces: matching.slice(0, TRACE_EVIDENCE_LIMIT).map((entry) =>
          traceOccurrence(entry.trace, entry.nodes.length, {
            timestamp: entry.nodes[0]!.span.startTime,
            durationMs: entry.nodes.reduce((sum, node) => sum + node.span.durationMs, 0),
            contributor: entry.nodes[0]!.span.nextSpanName ?? entry.nodes[0]!.span.name,
          }),
        ),
        measurements: [
          { label: 'matching calls', value: totalCalls },
          { label: 'matching traces', value: matching.length },
          { label: 'threshold', value: context.config.repeatedHttpMin },
          { label: 'fetch method', value: group.method },
          { label: 'endpoint', value: group.endpoint },
          { label: 'cache statuses', value: cacheSummary || 'unknown' },
          { label: 'loopback calls', value: loopbackCalls },
        ] satisfies DiagnosticMeasurement[],
      },
      verification: [
        'Confirm the calls target the same logical resource and are not intentionally independent.',
        'Check whether caching, request deduplication or batching is appropriate.',
        'Verify the endpoint count changes after the fix.',
      ],
      limitations: [
        SAMPLE_LIMITATION,
        REQUEST_ROOT_LIMITATION,
        'Only fetch spans that StackNext receives can be counted; missing instrumentation hides calls.',
        'Query strings and credentials are removed, so different query values share one endpoint.',
        'Repeated calls may be intentional, for example retries or independent resources.',
      ],
    })
  }
  return findings
}
