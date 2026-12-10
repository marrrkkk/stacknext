import {
  fingerprint,
  type DiagnosticFinding,
  type DiagnosticMeasurement,
  type DatabaseQueryListItem,
} from '@stacknext/core'
import {
  diagnosticFindingId,
  sqlFingerprint,
  sqlTableHint,
} from './fingerprints.js'
import {
  roundMs,
  type DiagnosticTraceModel,
} from './trace.js'
import {
  RULE_VERSION,
  SAMPLE_LIMITATION,
  NULL_DURATION_LIMITATION,
  REQUEST_ROOT_LIMITATION,
  TRACE_EVIDENCE_LIMIT,
  QUERY_EVIDENCE_LIMIT,
  ruleSummary,
  shortText,
  sanitizedText,
  canonicalRoute,
  uniqueStrings,
  methodFromRequest,
  limitTraceIds,
  traceOccurrence,
  queryEvidence,
  measuredDuration,
} from './rules-shared.js'
import type {
  RuleContext,
} from './rules-shared.js'
export function nPlusOneFindings(context: RuleContext): DiagnosticFinding[] {
  interface ShapeGroup {
    key: string
    route: string | null
    routeKey: string
    databaseSystem: string
    shape: string
    tableHint: string | null
    byTrace: Map<string, DatabaseQueryListItem[]>
    methods: Array<string | null>
  }

  const groups = new Map<string, ShapeGroup>()
  for (const query of context.snapshot.databaseQueries) {
    const traceId = query.resolvedTraceId
    if (!traceId) continue
    const trace = context.index.traces.get(traceId)
    if (!trace || trace.root === null) continue
    // A trace ID alone does not prove request attribution. Adapters attach the
    // active OTel span ID; absent or detached span evidence stays unverified.
    const node = query.spanId ? trace.bySpanId.get(query.spanId) : undefined
    if (!node?.attributed) continue
    const route = canonicalRoute(query.route) ?? trace.route
    const routeKey = trace.routeKey ?? route
    if (!route || !routeKey) continue
    const shape = sqlFingerprint(query.sql)
    if (shape === '') continue
    const key = `${routeKey}\u0000${query.databaseSystem.toLowerCase()}\u0000${shape}`
    const existing = groups.get(key)
    if (existing) {
      const existingQueries = existing.byTrace.get(traceId)
      if (existingQueries) existingQueries.push(query)
      else existing.byTrace.set(traceId, [query])
      existing.methods.push(methodFromRequest(trace))
    } else {
      groups.set(key, {
        key,
        route,
        routeKey,
        databaseSystem: sanitizedText(query.databaseSystem, 100) ?? '',
        shape,
        tableHint: sqlTableHint(shape),
        byTrace: new Map([[traceId, [query]]]),
        methods: [methodFromRequest(trace)],
      })
    }
  }

  const findings: DiagnosticFinding[] = []
  const rule = ruleSummary('n-plus-one-queries')
  for (const group of groups.values()) {
    const matchingTraces: Array<{
      trace: DiagnosticTraceModel
      queries: DatabaseQueryListItem[]
    }> = []
    for (const [traceId, queries] of group.byTrace.entries()) {
      if (queries.length < context.config.repeatedQueryMin) continue
      const trace = context.index.traces.get(traceId)
      if (!trace) continue
      matchingTraces.push({
        trace,
        queries: [...queries].sort(
          (a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id),
        ),
      })
    }
    if (matchingTraces.length === 0) continue
    matchingTraces.sort(
      (a, b) =>
        b.queries.length - a.queries.length ||
        b.trace.startTime - a.trace.startTime ||
        a.trace.traceId.localeCompare(b.trace.traceId),
    )
    const representative = matchingTraces[0]!
    const allMatchingQueries = matchingTraces.flatMap((entry) => entry.queries)
    const totalOccurrences = allMatchingQueries.length
    const measuredTotal = measuredDuration(allMatchingQueries)
    const methods = uniqueStrings(group.methods)
    const method = methods.length === 1 ? methods[0] ?? null : null
    const findingFingerprint = fingerprint([
      rule.id,
      group.route,
      group.databaseSystem.toLowerCase(),
      group.shape,
    ])
    const preview = shortText(group.shape, 180)
    const tableHint = group.tableHint ? ` Table hint: ${group.tableHint}.` : ''
    const measuredSummary =
      measuredTotal === null
        ? ' No query duration was measured.'
        : ` Measured query duration totals ${roundMs(measuredTotal)} ms (inclusive, not additive with span time).`
    const representativeDuration = measuredDuration(representative.queries)
    findings.push({
      id: diagnosticFindingId(rule.id, findingFingerprint, group.routeKey),
      ruleId: rule.id,
      ruleVersion: RULE_VERSION,
      category: rule.category,
      severity: rule.severity,
      status: 'possible',
      title: `Possible N+1 queries: ${totalOccurrences} similar ${group.databaseSystem} queries on ${group.routeKey}`,
      summary: `${totalOccurrences} queries with the same normalized SQL shape ran across ${matchingTraces.length} trace${matchingTraces.length === 1 ? '' : 's'} on ${group.routeKey}.`,
      detail: `The same normalized SQL shape ran ${representative.queries.length} times in the busiest trace ${representative.trace.traceId}${group.route ? ` (${group.route})` : ''}. This is consistent with a per-item query loop, but StackNext cannot confirm an N+1 bug without reviewing the calling code.${tableHint}${measuredSummary}`,
      route: group.route,
      method,
      traceIds: limitTraceIds(matchingTraces.map((entry) => entry.trace.traceId)),
      affectedTraceCount: matchingTraces.length,
      firstSeen: Math.min(...allMatchingQueries.map((query) => query.timestamp)),
      lastSeen: Math.max(...allMatchingQueries.map((query) => query.timestamp)),
      fingerprint: findingFingerprint,
      evidence: {
        traceIds: limitTraceIds(matchingTraces.map((entry) => entry.trace.traceId)),
        spans: [],
        queries: representative.queries.slice(0, QUERY_EVIDENCE_LIMIT).map(queryEvidence),
        errors: [],
        contributors: [],
        traces: matchingTraces
          .slice(0, TRACE_EVIDENCE_LIMIT)
          .map((entry) =>
            traceOccurrence(entry.trace, entry.queries.length, {
              timestamp: entry.queries[0]?.timestamp ?? entry.trace.startTime,
              durationMs: measuredDuration(entry.queries),
            }),
          ),
        measurements: [
          { label: 'matching queries', value: totalOccurrences },
          { label: 'matching traces', value: matchingTraces.length },
          { label: 'threshold', value: context.config.repeatedQueryMin },
          { label: 'database system', value: group.databaseSystem },
          { label: 'normalized SQL shape', value: preview },
          ...(group.tableHint ? [{ label: 'table hint', value: group.tableHint }] : []),
          {
            label: 'measured query duration',
            value: measuredTotal === null ? null : roundMs(measuredTotal),
            ...(measuredTotal === null ? {} : { unit: 'ms' }),
          },
          {
            label: 'busiest trace measured query duration',
            value:
              representativeDuration === null ? null : roundMs(representativeDuration),
            ...(representativeDuration === null ? {} : { unit: 'ms' }),
          },
        ] satisfies DiagnosticMeasurement[],
      },
      verification: [
        'Confirm that the query count matches a list size, page size or other per-item loop.',
        'Inspect the calling code and ORM loading strategy; StackNext does not read source or run EXPLAIN.',
        'Compare the behavior with a batched or joined query and verify the count drops.',
      ],
      limitations: [
        SAMPLE_LIMITATION,
        NULL_DURATION_LIMITATION,
        REQUEST_ROOT_LIMITATION,
        'SQL bind values are never captured; the fingerprint replaces literals and parameters.',
        'Repeated query shapes can be intentional, for example when fetching independent resources.',
      ],
    })
  }
  return findings
}
