import {
  RENDER_SPAN_TYPES,
  REQUEST_ROOT_SPAN_TYPES,
  ROUTE_HANDLER_SPAN_TYPES,
  classifySpanCategory,
  isStandardNextSpanType,
  type StackNextSpanCategory,
} from './framework.js'
import {
  clampLimit,
  includesText,
  resolveErrorTrace,
  type TraceBucket,
  type TraceIndexEntry,
} from './store-index.js'
import type { CoverageEvidence } from './coverage.js'
import type { DiagnosticSnapshot } from './diagnostics.js'
import type {
  DatabaseFilters,
  DatabaseQueryListItem,
  ErrorFilters,
  ErrorGroup,
  ErrorListItem,
  PageResult,
  RequestFilters,
  RequestSummary,
  StackNextDatabaseQuery,
  StackNextError,
  StackNextSpan,
  StoreSummary,
  TraceDetail,
  TraceListResult,
  TraceSummary,
} from './types.js'

const DEFAULT_LIST_LIMIT = 50
const MAX_LIST_LIMIT = 200
export const SUMMARY_TOP_COUNT = 5

export function paginateTraces(
  buckets: Map<string, TraceBucket>,
  filters: RequestFilters,
  requestDurations = false,
): TraceListResult {
const q = filters.q?.trim().toLowerCase()
const method = filters.method?.trim().toUpperCase()
const status = filters.status?.trim().toLowerCase()
const items: TraceSummary[] = []
for (const bucket of buckets.values()) {
  if (bucket.spans.length === 0 && bucket.errors.length === 0) continue
  const request = bucket.request
  if (filters.httpOnly === true && request === null) continue
  const rootSpan = bucket.rootSpan
  const summary: TraceSummary = {
    traceId: bucket.traceId,
    rootName: request?.name ?? rootSpan?.name ?? 'Uncorrelated error',
    rootSpanId: rootSpan?.spanId ?? null,
    serviceName: rootSpan?.serviceName ?? request?.serviceName ?? 'unknown',
    startTime: bucket.startTime,
    endTime: bucket.endTime,
    durationMs: Math.max(0, bucket.endTime - bucket.startTime),
    spanCount: bucket.spans.length,
    errorCount: bucket.errors.length,
    databaseQueryCount: bucket.queries.length,
    failed: bucket.failed,
    request,
  }
  if (q && !(
    includesText(summary.rootName, q) ||
    includesText(summary.traceId, q) ||
    includesText(summary.serviceName, q) ||
    includesText(request?.route, q) ||
    includesText(request?.method, q) ||
    includesText(String(request?.statusCode ?? ''), q)
  )) {
    continue
  }
  if (method && request?.method !== method) continue
  if (status && status !== 'all') {
    if (status === 'error') {
      if (!summary.failed) continue
    } else if (status.includes('xx')) {
      if (request?.statusClass !== status) continue
    } else if (/^\d{3}$/.test(status)) {
      if (request?.statusCode !== Number(status)) continue
    } else {
      continue
    }
  }
  if (filters.slow === true && request?.slow !== true) continue
  if (
    typeof filters.minDuration === 'number' &&
    (requestDurations ? request?.durationMs ?? 0 : summary.durationMs) < filters.minDuration
  ) {
    continue
  }
  items.push(summary)
}
const sort = filters.sort ?? 'recent'
items.sort((a, b) => {
  if (sort === 'slowest') {
    return requestDurations
      ? (b.request?.durationMs ?? 0) - (a.request?.durationMs ?? 0)
      : b.durationMs - a.durationMs
  }
  if (sort === 'oldest') return a.startTime - b.startTime
  return b.startTime - a.startTime
})
const total = items.length
const limit = clampLimit(filters.limit, DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT)
const offset = Math.max(0, Math.trunc(filters.offset ?? 0))
return { items: items.slice(offset, offset + limit), total, limit, offset }
}

export function recentErrorsList(
  errors: Iterable<StackNextError>,
  index: TraceIndexEntry,
  limit: number,
): ErrorListItem[] {
const candidates: Array<{ error: StackNextError; sequence: number }> = []
let sequence = 0
for (const error of errors) {
  candidates.push({ error, sequence })
  sequence += 1
}
candidates.sort(
  (a, b) => b.error.timestamp - a.error.timestamp || a.sequence - b.sequence,
)
return candidates.slice(0, limit).map(({ error }) => ({
  ...error,
  resolvedTraceId: resolveErrorTrace(error, index),
}))

}

export function computeStoreSummary(args: {
  index: TraceIndexEntry
  spans: Iterable<StackNextSpan>
  errors: Iterable<StackNextError>
  queries: Iterable<StackNextDatabaseQuery>
  counts: { spans: number; errors: number; queries: number }
  recentErrors: ErrorListItem[]
}): StoreSummary {
  const { index, spans, errors, queries, counts, recentErrors } = args
const requests: RequestSummary[] = []
for (const bucket of index.buckets.values()) {
  if (bucket.request) requests.push(bucket.request)
}
const durations = requests
  .map((request) => request.durationMs)
  .filter((duration): duration is number => duration !== null)
  .sort((a, b) => a - b)
const avgDurationMs =
  durations.length > 0
    ? Math.round(
        (durations.reduce((sum, duration) => sum + duration, 0) / durations.length) * 10,
      ) / 10
    : null
const p95Index = durations.length > 0
  ? Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1)
  : -1
const p95DurationMs = p95Index >= 0 ? durations[p95Index] ?? null : null
// One folded pass for fetch count and event-time bounds; the old code
// materialized three arrays and spread them into Math.min/max.
let fetchCount = 0
let firstEventTime: number | null = null
let lastEventTime: number | null = null
let lastReceivedAt: number | null = null
const trackEvent = (time: number, receivedAt: number): void => {
  if (firstEventTime === null || time < firstEventTime) firstEventTime = time
  if (lastEventTime === null || time > lastEventTime) lastEventTime = time
  if (lastReceivedAt === null || receivedAt > lastReceivedAt) lastReceivedAt = receivedAt
}
for (const span of spans) {
  if (
    span.nextSpanType === 'AppRender.fetch' ||
    (span.kind === 'client' && typeof span.attributes['http.url'] === 'string')
  ) {
    fetchCount += 1
  }
  trackEvent(span.startTime, span.receivedAt)
}
for (const error of errors) trackEvent(error.timestamp, error.receivedAt)
for (const query of queries) trackEvent(query.timestamp, query.receivedAt)
const result: StoreSummary = {
  totalRequests: requests.length,
  failedRequests: requests.filter((request) => request.failed).length,
  slowRequests: requests.filter((request) => request.slow).length,
  avgDurationMs,
  p95DurationMs,
  spanCount: counts.spans,
  errorCount: counts.errors,
  databaseQueryCount: counts.queries,
  fetchCount,
  slowestRequests: requests
    .sort((a, b) => (b.durationMs ?? 0) - (a.durationMs ?? 0))
    .slice(0, SUMMARY_TOP_COUNT),
  recentErrors,
  firstEventTime,
  lastEventTime,
  lastReceivedAt,
}
  return result
}

export function computeCoverageEvidence(args: {
  spans: Iterable<StackNextSpan>
  errors: Iterable<StackNextError>
  queries: Iterable<StackNextDatabaseQuery>
  counts: { errors: number; queries: number }
  requestCount: number
  retentionMs: number
}): CoverageEvidence {
  const { spans, errors, queries, counts, requestCount, retentionMs } = args
const spanTypes = Object.create(null) as CoverageEvidence['spanTypes']
const categoryCounts: Record<StackNextSpanCategory, number> = {
  framework: 0,
  app: 0,
  database: 0,
  fetch: 0,
}
const querySources: CoverageEvidence['querySources'] = {
  drizzle: 0,
  prisma: 0,
  manual: 0,
}
const querySourceLastSeen: CoverageEvidence['querySourceLastSeen'] = {
  drizzle: null,
  prisma: null,
  manual: null,
}
const verboseTypes = new Set<string>()
let firstEventTime: number | null = null
let lastEventTime: number | null = null
let spanCount = 0
let requestRootSpans = 0
let renderSpans = 0
let routeHandlerSpans = 0
let fetchSpans = 0
let databaseSpans = 0
let customSpans = 0
let actionSpans = 0
let fetchLastSeen: number | null = null
let customLastSeen: number | null = null
let actionLastSeen: number | null = null

const trackTime = (time: number): void => {
  if (firstEventTime === null || time < firstEventTime) firstEventTime = time
  if (lastEventTime === null || time > lastEventTime) lastEventTime = time
}

for (const span of spans) {
  spanCount += 1
  trackTime(span.startTime)
  const type = span.nextSpanType
  if (type !== undefined && type !== '') {
    const existing = Object.hasOwn(spanTypes, type) ? spanTypes[type] : undefined
    if (existing) {
      existing.count += 1
      existing.lastSeen =
        existing.lastSeen === null
          ? span.startTime
          : Math.max(existing.lastSeen, span.startTime)
    } else {
      spanTypes[type] = { count: 1, lastSeen: span.startTime }
    }
    if (!isStandardNextSpanType(type)) verboseTypes.add(type)
    if (REQUEST_ROOT_SPAN_TYPES.has(type)) requestRootSpans += 1
    if (RENDER_SPAN_TYPES.has(type)) renderSpans += 1
    if (ROUTE_HANDLER_SPAN_TYPES.has(type)) routeHandlerSpans += 1
  }
  const category = classifySpanCategory(span)
  categoryCounts[category] += 1
  if (category === 'fetch') {
    fetchSpans += 1
    fetchLastSeen =
      fetchLastSeen === null
        ? span.startTime
        : Math.max(fetchLastSeen, span.startTime)
  }
  if (category === 'database') databaseSpans += 1
  const manualKind = span.attributes['stacknext.span.kind']
  const isAction = manualKind === 'action'
  const isCustom =
    manualKind === 'custom' || span.attributes['stacknext.manual'] === true
  if (isAction) {
    actionSpans += 1
    actionLastSeen =
      actionLastSeen === null
        ? span.startTime
        : Math.max(actionLastSeen, span.startTime)
  } else if (isCustom) {
    customSpans += 1
    customLastSeen =
      customLastSeen === null
        ? span.startTime
        : Math.max(customLastSeen, span.startTime)
  }
}

let errorLastSeen: number | null = null
for (const error of errors) {
  trackTime(error.timestamp)
  errorLastSeen =
    errorLastSeen === null
      ? error.timestamp
      : Math.max(errorLastSeen, error.timestamp)
}

let queryLastSeen: number | null = null
for (const query of queries) {
  trackTime(query.timestamp)
  querySources[query.source] += 1
  const previous = querySourceLastSeen[query.source]
  querySourceLastSeen[query.source] =
    previous === null ? query.timestamp : Math.max(previous, query.timestamp)
  queryLastSeen =
    queryLastSeen === null
      ? query.timestamp
      : Math.max(queryLastSeen, query.timestamp)
}

const result: CoverageEvidence = {
  sample: {
    firstEventTime,
    lastEventTime,
    spanCount,
    errorCount: counts.errors,
    databaseQueryCount: counts.queries,
    requestCount,
    retentionMs,
    errorLastSeen,
    queryLastSeen,
  },
  spanTypes,
  categoryCounts,
  requestRootSpans,
  renderSpans,
  routeHandlerSpans,
  fetchSpans,
  databaseSpans,
  customSpans,
  actionSpans,
  fetchLastSeen,
  customLastSeen,
  actionLastSeen,
  verboseSpanTypes: [...verboseTypes].sort(),
  querySources,
  querySourceLastSeen,
}
  return result
}

export function buildDiagnosticSnapshot(args: {
  index: TraceIndexEntry
  errors: Iterable<StackNextError>
  queries: Iterable<StackNextDatabaseQuery>
  revision: number
  retentionMs: number
}): DiagnosticSnapshot {
  const { index, errors: errorValues, queries: queryValues, revision, retentionMs } = args
const requests = index.requests
const errors: ErrorListItem[] = []
for (const error of errorValues) {
  errors.push({
    ...error,
    resolvedTraceId: resolveErrorTrace(error, index),
  })
}
const queries: DatabaseQueryListItem[] = [...queryValues].map((query) => {
  const resolvedTraceId = query.traceId ?? null
  const request = resolvedTraceId ? requests.get(resolvedTraceId) : undefined
  return {
    ...query,
    resolvedTraceId,
    route: request?.route ?? null,
  }
})
const spans = [...index.sortedSpans]
let firstEventTime: number | null = null
let lastEventTime: number | null = null
const trackTime = (time: number): void => {
  if (firstEventTime === null || time < firstEventTime) firstEventTime = time
  if (lastEventTime === null || time > lastEventTime) lastEventTime = time
}
for (const span of spans) trackTime(span.startTime)
for (const error of errors) trackTime(error.timestamp)
for (const query of queries) trackTime(query.timestamp)
return {
  revision,
  spans,
  errors: errors.sort((a, b) => a.timestamp - b.timestamp),
  databaseQueries: queries.sort((a, b) => a.timestamp - b.timestamp),
  requests: [...requests.values()].sort((a, b) => a.timestamp - b.timestamp),
  firstEventTime,
  lastEventTime,
  retentionMs,
}
}

export function buildTraceDetail(
  bucket: TraceBucket,
  traceId: string,
  pinned: boolean,
): TraceDetail | null {
// Bucket spans are already start-sorted; copy so callers can never mutate
// the cached index. Errors/queries keep insertion order in the bucket.
const spans = [...bucket.spans]
const errors = [...bucket.errors].sort((a, b) => a.timestamp - b.timestamp)
const queries = [...bucket.queries].sort((a, b) => a.timestamp - b.timestamp)
if (spans.length === 0 && errors.length === 0 && queries.length === 0) return null
const request = bucket.request
const presentSpanIds = new Set(spans.map((span) => span.spanId))
const missingParentSpanIds = [
  ...new Set(
    spans
      .map((span) => span.parentSpanId)
      .filter(
        (parent): parent is string =>
          Boolean(parent) && !presentSpanIds.has(parent as string),
      ),
  ),
]
const startTime = spans[0]?.startTime ?? errors[0]?.timestamp ?? 0
const endTime = spans.reduce((max, span) => Math.max(max, span.endTime), startTime)
const warnings: TraceDetail['warnings'] = []
for (const parentSpanId of missingParentSpanIds) {
  warnings.push({
    code: 'missing-parent',
    message: `Parent span ${parentSpanId} is not in this trace. The span may have been dropped, exported late, or originated in another process.`,
    spanId: spans.find((span) => span.parentSpanId === parentSpanId)?.spanId,
  })
}
if (queries.some((query) => query.durationMs === null)) {
  warnings.push({
    code: 'unmeasured-query-duration',
    message:
      'One or more database queries have no measured duration. Null durations are never treated as zero.',
  })
}
if (request === null && spans.length > 0) {
  warnings.push({
    code: 'no-request-root',
    message:
      'No request-root span was found. Span durations and overlaps do not describe total request time.',
  })
}
return {
  traceId,
  request,
  spans,
  errors,
  databaseQueries: queries,
  startTime,
  endTime,
  durationMs: Math.max(0, endTime - startTime),
  missingParentSpanIds,
  warnings,
  pinned,
}
}

function groupErrorList(errors: ErrorListItem[]): ErrorGroup[] {
const groups = new Map<string, ErrorGroup>()
for (const error of errors) {
  const existing = groups.get(error.fingerprint)
  if (existing) {
    existing.count += 1
    existing.firstSeen = Math.min(existing.firstSeen, error.timestamp)
    if (error.timestamp > existing.lastSeen) {
      existing.lastSeen = error.timestamp
      existing.latestErrorId = error.id
      existing.traceId = error.resolvedTraceId
    }
  } else {
    groups.set(error.fingerprint, {
      fingerprint: error.fingerprint,
      name: error.name,
      message: error.message,
      route: error.route ?? null,
      count: 1,
      firstSeen: error.timestamp,
      lastSeen: error.timestamp,
      latestErrorId: error.id,
      traceId: error.resolvedTraceId,
    })
  }
}
return [...groups.values()].sort((a, b) => b.lastSeen - a.lastSeen)
}

export function listErrorsFromMaps(
  errors: Iterable<StackNextError>,
  index: TraceIndexEntry,
  filters: ErrorFilters,
): PageResult<ErrorListItem> & { groups: ErrorGroup[] } {
const q = filters.q?.trim().toLowerCase()
const route = filters.route?.trim().toLowerCase()
const name = filters.name?.trim().toLowerCase()
const allItems: ErrorListItem[] = []
for (const error of errors) {
  const resolvedTraceId = resolveErrorTrace(error, index)
  allItems.push({ ...error, resolvedTraceId })
}
const filtered = allItems.filter((error) => {
  if (q && !(
    includesText(error.message, q) ||
    includesText(error.name, q) ||
    includesText(error.route, q) ||
    includesText(error.digest, q)
  )) return false
  if (route && !includesText(error.route, route) && !includesText(error.requestPath, route)) {
    return false
  }
  if (name && error.name.toLowerCase() !== name) return false
  return true
})
filtered.sort((a, b) => b.timestamp - a.timestamp)
const groups = groupErrorList(filtered)
const total = filtered.length
const limit = clampLimit(filters.limit, DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT)
const offset = Math.max(0, Math.trunc(filters.offset ?? 0))
return {
  items: filtered.slice(offset, offset + limit),
  total,
  limit,
  offset,
  groups,
}
}

export function getErrorFromMaps(
  errors: Map<string, StackNextError>,
  index: TraceIndexEntry,
  id: string,
  getTrace: (traceId: string) => TraceDetail | null,
): { error: ErrorListItem; trace: TraceDetail | null } | null {
  const error = errors.get(id)
  if (!error) return null
  const resolvedTraceId = resolveErrorTrace(error, index)
  return {
    error: { ...error, resolvedTraceId },
    trace: resolvedTraceId ? getTrace(resolvedTraceId) : null,
  }
}

export function listDatabaseQueriesFromMaps(
  queries: Iterable<StackNextDatabaseQuery>,
  requests: Map<string, RequestSummary>,
  filters: DatabaseFilters,
): PageResult<DatabaseQueryListItem> {
const q = filters.q?.trim().toLowerCase()
const traceId = filters.traceId?.trim()
const databaseSystem = filters.databaseSystem?.trim().toLowerCase()
const items = [...queries]
  .map((query): DatabaseQueryListItem => {
    const resolvedTraceId = query.traceId ?? null
    const request = resolvedTraceId ? requests.get(resolvedTraceId) : undefined
    return {
      ...query,
      resolvedTraceId,
      route: request?.route ?? null,
    }
  })
  .filter((query) => {
    if (traceId && query.resolvedTraceId !== traceId) return false
    if (databaseSystem && query.databaseSystem.toLowerCase() !== databaseSystem) return false
    if (
      typeof filters.minDuration === 'number' &&
      (query.durationMs === null || query.durationMs < filters.minDuration)
    ) {
      return false
    }
    if (q && !(
      includesText(query.sql, q) ||
      includesText(query.databaseSystem, q) ||
      includesText(query.route, q) ||
      includesText(query.errorMessage, q)
    )) {
      return false
    }
    return true
  })
  .sort((a, b) => b.timestamp - a.timestamp)
const total = items.length
const limit = clampLimit(filters.limit, DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT)
const offset = Math.max(0, Math.trunc(filters.offset ?? 0))
return { items: items.slice(offset, offset + limit), total, limit, offset }
}
