import {
  DIAGNOSTIC_RULES,
  STACKNEXT_DIAGNOSTICS_RULE_SET_VERSION,
  redactSourceHint,
  redactText,
  stripUrlQueryInText,
  type DiagnosticContributor,
  type DiagnosticErrorEvidence,
  type DiagnosticFinding,
  type DiagnosticQueryEvidence,
  type DiagnosticSnapshot,
  type DiagnosticTraceOccurrence,
  type DatabaseQueryListItem,
  type StackNextConfig,
  type StackNextDatabaseQuery,
  type StackNextError,
} from '@stacknext/core'
import {
  safeRoute,
  safeSpanName,
} from './classify.js'
import {
  sqlPreview,
  sqlShapeFingerprint,
} from './fingerprints.js'
import {
  normalizeRoute,
  roundMs,
  type DiagnosticTraceIndex,
  type DiagnosticTraceModel,
  type TraceSpanNode,
} from './trace.js'

export interface DiagnosticRuleContext {
  snapshot: DiagnosticSnapshot
  config: StackNextConfig['diagnostics']
  /** Top-level request threshold used by the request summary and slow-request rule. */
  slowRequestMs: number
  /** Optional pre-built index; the engine builds one and passes it in. */
  traceIndex?: DiagnosticTraceIndex
}

export interface RuleContext {
  snapshot: DiagnosticSnapshot
  config: StackNextConfig['diagnostics']
  slowRequestMs: number
  index: DiagnosticTraceIndex
}

interface RouteGroup {
  key: string
  route: string | null
  method: string | null
  traces: DiagnosticTraceModel[]
}

export const RULE_VERSION = STACKNEXT_DIAGNOSTICS_RULE_SET_VERSION

export const SAMPLE_LIMITATION =
  'Only the current in-memory retention window is analyzed; findings disappear when evidence ages out.'

export const NULL_DURATION_LIMITATION =
  'Database durations can be null when an adapter does not measure them. Null is never treated as zero.'

export const REQUEST_ROOT_LIMITATION =
  'Request-level rules only analyze traces with a captured request root. Spans without an attributable root are reported as a sample note instead of a finding.'

const TRACE_ID_LIMIT = 50
export const TRACE_EVIDENCE_LIMIT = 20
export const SPAN_EVIDENCE_LIMIT = 10
export const QUERY_EVIDENCE_LIMIT = 10
export const ERROR_EVIDENCE_LIMIT = 10
const CONTRIBUTOR_LIMIT = 10

export function ruleSummary(ruleId: DiagnosticFinding['ruleId']) {
  const rule = DIAGNOSTIC_RULES.find((entry) => entry.id === ruleId)
  if (!rule) throw new Error(`Unknown diagnostic rule: ${ruleId}`)
  return rule
}

export function formatTimestamp(value: number): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'unknown time' : date.toISOString()
}

export function shortText(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value
  return `${value.slice(0, maxLength)}…`
}

export function sanitizedText(value: string | null | undefined, maxLength: number): string | null {
  if (!value) return null
  const safe = stripUrlQueryInText(redactText(value, maxLength))
  return safe === '' ? null : safe
}

export function canonicalRoute(value: string | null | undefined): string | null {
  const safe = safeRoute(value)
  if (!safe) return null
  return safe.startsWith('/') ? normalizeRoute(safe) : safe
}

export function stringAttribute(
  attributes: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = attributes[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return undefined
}

export function uniqueStrings(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))]
}

export function commonString(values: Array<string | null | undefined>): string | null {
  const unique = uniqueStrings(values)
  return unique.length === 1 ? unique[0] ?? null : null
}

export function methodFromRequest(trace: DiagnosticTraceModel): string | null {
  const nameMethod = /^([A-Z]+)\s+/.exec(trace.request?.name ?? '')?.[1]
  return trace.method ?? nameMethod?.toUpperCase() ?? null
}

export function routeGroups(traces: DiagnosticTraceModel[]): RouteGroup[] {
  const groups = new Map<string, RouteGroup>()
  for (const trace of traces) {
    const key = trace.routeKey ?? methodFromRequest(trace) ?? 'unknown-route'
    const existing = groups.get(key)
    if (existing) existing.traces.push(trace)
    else {
      groups.set(key, {
        key,
        route: trace.route,
        method: methodFromRequest(trace),
        traces: [trace],
      })
    }
  }
  for (const group of groups.values()) {
    group.traces.sort((a, b) => a.startTime - b.startTime || a.traceId.localeCompare(b.traceId))
    group.method = commonString(group.traces.map((trace) => methodFromRequest(trace)))
  }
  return [...groups.values()].sort(
    (a, b) => a.key.localeCompare(b.key) || a.traces[0]!.traceId.localeCompare(b.traces[0]!.traceId),
  )
}

const traceMembership = new WeakMap<string[], Set<string>>()

export function findingMatchesTrace(finding: DiagnosticFinding, traceId: string): boolean {
  return traceMembership.get(finding.traceIds)?.has(traceId) ?? finding.traceIds.includes(traceId)
}

export function limitTraceIds(traceIds: Array<string | null | undefined>): string[] {
  const all = uniqueStrings(traceIds)
  const limited = all.slice(0, TRACE_ID_LIMIT)
  traceMembership.set(limited, new Set(all))
  return limited
}

export function traceOccurrence(
  trace: DiagnosticTraceModel,
  occurrenceCount: number,
  options: { timestamp?: number; durationMs?: number | null; contributor?: string | null } = {},
): DiagnosticTraceOccurrence {
  const duration = options.durationMs
  const contributor = options.contributor ? safeSpanName(options.contributor) : null
  return {
    traceId: trace.traceId,
    timestamp: options.timestamp ?? trace.request?.timestamp ?? trace.startTime,
    occurrences: occurrenceCount,
    ...(duration !== null && duration !== undefined ? { durationMs: roundMs(duration) } : {}),
    ...(contributor ? { contributor } : {}),
  }
}

export function boundedContributors(contributors: DiagnosticContributor[]): DiagnosticContributor[] {
  const seen = new Set<string>()
  const result: DiagnosticContributor[] = []
  for (const contributor of contributors) {
    const key = `${contributor.traceId ?? ''}\u0000${contributor.spanId ?? ''}\u0000${contributor.label}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(contributor)
    if (result.length >= CONTRIBUTOR_LIMIT) break
  }
  return result
}

export function queryEvidence(query: StackNextDatabaseQuery): DiagnosticQueryEvidence {
  return {
    id: query.id,
    traceId: query.traceId ?? null,
    ...(query.spanId ? { spanId: query.spanId } : {}),
    sqlFingerprint: sqlShapeFingerprint(query.sql),
    sqlPreview: sqlPreview(query.sql),
    durationMs: query.durationMs,
    databaseSystem: sanitizedText(query.databaseSystem, 100) ?? '',
    ...(query.operation ? { operation: sanitizedText(query.operation, 200) ?? '' } : {}),
    success: query.success,
    timestamp: query.timestamp,
  }
}

export function errorEvidence(
  error: StackNextError & { resolvedTraceId?: string | null },
  groupFingerprint: string,
  trace: DiagnosticTraceModel | null,
  deepest: TraceSpanNode | null,
  sourceHints = false,
): DiagnosticErrorEvidence {
  const route = canonicalRoute(error.route ?? error.requestPath) ?? trace?.route ?? null
  const routeType = sanitizedText(error.routeType, 100)
  const renderSource = sanitizedText(error.renderSource, 100)
  const renderType = sanitizedText(error.renderType, 100)
  const revalidateReason = sanitizedText(
    stringAttribute(error.attributes, 'next.revalidate_reason', 'revalidateReason'),
    100,
  )
  const routerKind = sanitizedText(error.routerKind, 100)
  const digest = sanitizedText(error.digest, 1_000)
  const spanId = deepest?.span.spanId ?? error.spanId
  return {
    id: error.id,
    name: shortText(stripUrlQueryInText(redactText(error.name, 200)), 200),
    message: shortText(stripUrlQueryInText(redactText(error.message, 600)), 600),
    timestamp: error.timestamp,
    ...(route ? { route } : {}),
    ...(error.method ? { method: error.method } : {}),
    traceId: error.resolvedTraceId ?? error.traceId ?? null,
    fingerprint: groupFingerprint,
    ...(routeType ? { routeType } : {}),
    ...(renderSource ? { renderSource } : {}),
    ...(renderType ? { renderType } : {}),
    ...(revalidateReason ? { revalidateReason } : {}),
    ...(routerKind ? { routerKind } : {}),
    ...(digest ? { digest } : {}),
    ...(trace?.statusCode !== null && trace?.statusCode !== undefined
      ? { statusCode: trace.statusCode }
      : {}),
    ...(spanId ? { spanId } : {}),
    ...(sourceHints
      ? (() => {
          const hint = redactSourceHint(error.stack)
          return hint ? { sourceHint: hint } : {}
        })()
      : {}),
  }
}

export function measuredDuration(queries: DatabaseQueryListItem[]): number | null {
  const measured = queries
    .map((query) => query.durationMs)
    .filter((duration): duration is number => duration !== null && Number.isFinite(duration))
  if (measured.length === 0) return null
  return measured.reduce((sum, duration) => sum + duration, 0)
}
