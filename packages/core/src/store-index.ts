import type {
  RequestStatusClass,
  RequestSummary,
  StackNextDatabaseQuery,
  StackNextError,
  StackNextSpan,
} from './types.js'

const HTTP_METHOD_PREFIX = /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE|CONNECT)\s+/
export const MAX_INDEX_CACHE_ENTRIES = 4
/**
 * Window for correlating an error without a trace id to a request by
 * route + method + nearest timestamp. Exact trace ids never use this.
 */
export const ERROR_TRACE_CORRELATION_WINDOW_MS = 30_000

export interface TraceBucket {
  traceId: string
  spans: StackNextSpan[]
  errors: StackNextError[]
  queries: StackNextDatabaseQuery[]
  request: RequestSummary | null
  /** Derived once when the index is built; read paths must not recompute. */
  startTime: number
  endTime: number
  rootSpan: StackNextSpan | undefined
  failed: boolean
}

/** Requests for one route, sorted by timestamp and split by method. */
interface RoutedRequests {
  byTimestamp: RequestSummary[]
  byMethod: Map<string, RequestSummary[]>
}

export interface TraceIndexEntry {
  buckets: Map<string, TraceBucket>
  requests: Map<string, RequestSummary>
  /** All spans globally sorted by (startTime, spanId), computed once. */
  sortedSpans: StackNextSpan[]
  /** Requests keyed by their own route. */
  requestsByRoute: Map<string, RoutedRequests>
  /** Requests keyed by any span route in their trace (span-route correlation). */
  requestsBySpanRoute: Map<string, RoutedRequests>
  /** Insertion position per request, for exact correlation tie-breaking. */
  requestOrder: Map<string, number>
}

export function clampLimit(value: number | undefined, fallback: number, maximum: number): number {
  if (!Number.isFinite(value) || value === undefined) return fallback
  return Math.min(maximum, Math.max(1, Math.trunc(value)))
}

export function statusClass(statusCode: number | null): RequestStatusClass {
  if (statusCode === null) return 'none'
  const bucket = Math.floor(statusCode / 100)
  if (bucket >= 2 && bucket <= 5) return `${bucket}xx` as RequestStatusClass
  return 'none'
}

export function includesText(haystack: string | null | undefined, needle: string): boolean {
  return haystack?.toLowerCase().includes(needle) === true
}

export function byStartAscending(a: StackNextSpan, b: StackNextSpan): number {
  return a.startTime - b.startTime || a.spanId.localeCompare(b.spanId)
}

/**
 * Sorts each route list by (timestamp, request order) and groups it by
 * method. Sorting once per index build turns error correlation from a
 * scan of every request into a binary search per candidate source.
 */
function finalizeRoutedRequests(
  lists: Map<string, RequestSummary[]>,
  requestOrder: Map<string, number>,
): Map<string, RoutedRequests> {
  const routed = new Map<string, RoutedRequests>()
  for (const [route, requests] of lists) {
    requests.sort(
      (a, b) =>
        a.timestamp - b.timestamp ||
        (requestOrder.get(a.traceId) ?? 0) - (requestOrder.get(b.traceId) ?? 0),
    )
    const byMethod = new Map<string, RequestSummary[]>()
    for (const request of requests) {
      const key = request.method ?? ''
      const grouped = byMethod.get(key)
      if (grouped) grouped.push(request)
      else byMethod.set(key, [request])
    }
    routed.set(route, { byTimestamp: requests, byMethod })
  }
  return routed
}

interface NearestRequest {
  traceId: string
  distance: number
  order: number
}

/**
 * Nearest request by timestamp within `windowMs` in a list sorted by
 * (timestamp, order). Expands outward from the insertion point and stops
 * once both sides are farther than the best distance found (equal-distance
 * entries are still examined for the request-order tie-break).
 */
function nearestRequestByTimestamp(
  list: readonly RequestSummary[],
  timestamp: number,
  windowMs: number,
  requestOrder: Map<string, number>,
): NearestRequest | null {
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (list[mid]!.timestamp < timestamp) lo = mid + 1
    else hi = mid
  }
  let left = lo - 1
  let right = lo
  let best: NearestRequest | null = null
  for (;;) {
    const leftDistance = left >= 0 ? timestamp - list[left]!.timestamp : Infinity
    const rightDistance =
      right < list.length ? list[right]!.timestamp - timestamp : Infinity
    const distance = Math.min(leftDistance, rightDistance)
    if (distance > windowMs) break
    if (best && distance > best.distance) break
    if (leftDistance <= rightDistance) {
      const request = list[left]!
      left -= 1
      const order = requestOrder.get(request.traceId) ?? 0
      if (!best || distance < best.distance || (distance === best.distance && order < best.order)) {
        best = { traceId: request.traceId, distance, order }
      }
    }
    if (rightDistance <= leftDistance) {
      const request = list[right]!
      right += 1
      const order = requestOrder.get(request.traceId) ?? 0
      if (!best || distance < best.distance || (distance === best.distance && order < best.order)) {
        best = { traceId: request.traceId, distance, order }
      }
    }
  }
  return best
}

function findRequestRoot(spans: StackNextSpan[]): StackNextSpan | undefined {
  // Linear minimum by the same ordering `sort(byStartAscending)[0]` picked;
  // the strict `<` keeps the input-earliest span on exact ties, like the
  // stable sort did, without allocating filtered/sorted copies.
  let best: StackNextSpan | undefined
  for (const span of spans) {
    if (
      span.nextSpanType !== 'BaseServer.handleRequest' &&
      !(span.kind === 'server' && !span.parentSpanId)
    ) {
      continue
    }
    if (!best || byStartAscending(span, best) < 0) best = span
  }
  return best
}

function spansByTrace(spans: Iterable<StackNextSpan>): Map<string, StackNextSpan[]> {
  const map = new Map<string, StackNextSpan[]>()
  for (const span of spans) {
    const list = map.get(span.traceId)
    if (list) list.push(span)
    else map.set(span.traceId, [span])
  }
  for (const list of map.values()) list.sort(byStartAscending)
  return map
}

function errorsByTrace(errors: Iterable<StackNextError>): Map<string, StackNextError[]> {
  const map = new Map<string, StackNextError[]>()
  for (const error of errors) {
    if (!error.traceId) continue
    const list = map.get(error.traceId)
    if (list) list.push(error)
    else map.set(error.traceId, [error])
  }
  return map
}

function queriesByTrace(queries: Iterable<StackNextDatabaseQuery>): Map<string, StackNextDatabaseQuery[]> {
  const map = new Map<string, StackNextDatabaseQuery[]>()
  for (const query of queries) {
    if (!query.traceId) continue
    const list = map.get(query.traceId)
    if (list) list.push(query)
    else map.set(query.traceId, [query])
  }
  return map
}

function buildRequest(
traceId: string,
spans: StackNextSpan[],
errors: StackNextError[],
queries: StackNextDatabaseQuery[],
slowRequestMs: number,
isPinned: (traceId: string) => boolean,
): { request: RequestSummary | null; rootSpan: StackNextSpan | undefined } {
  const root = findRequestRoot(spans)
  if (!root) return { request: null, rootSpan: undefined }
  const nameWithoutMethod = root.name.replace(HTTP_METHOD_PREFIX, '')
  const route = root.route ?? (nameWithoutMethod !== root.name ? nameWithoutMethod : null)
  const method = root.method ?? root.name.split(' ', 1)[0]?.toUpperCase() ?? null
  const statusCode = root.statusCode ?? null
  const durationMs = Math.max(0, root.durationMs)
  const errorCount = errors.length
  const failed = (statusCode !== null && statusCode >= 500) || errorCount > 0
  let fetchCount = 0
  for (const span of spans) {
    if (
      span.nextSpanType === 'AppRender.fetch' ||
      (span.kind === 'client' && typeof span.attributes['http.url'] === 'string')
    ) {
      fetchCount += 1
    }
  }
  return {
    request: {
      id: traceId,
      traceId,
      name: root.name,
      method: method ?? null,
      route,
      statusCode,
      statusClass: statusClass(statusCode),
      durationMs,
      timestamp: root.startTime,
      endTime: root.endTime,
      spanCount: spans.length,
      errorCount,
      databaseQueryCount: queries.length,
      fetchCount,
      failed,
      slow: durationMs >= slowRequestMs,
      pinned: isPinned(traceId),
      serviceName: root.serviceName,
    },
    rootSpan: root,
  }
}

export function resolveErrorTrace(error: StackNextError, index: TraceIndexEntry): string | null {
  if (error.traceId) return error.traceId
  const target = error.requestPath ?? error.route
  if (!target) return null
  // Candidate sources are exactly the requests the old linear scan could
  // match: request route === target, request route === error.route, or
  // any span route in the trace === target. The global winner is the
  // minimum by (distance, request order) over the per-source winners, and
  // request order is unique per request, so sources need no dedupe.
  const sources: RoutedRequests[] = []
  const byRequestRoute = index.requestsByRoute.get(target)
  if (byRequestRoute) sources.push(byRequestRoute)
  if (error.route && error.route !== target) {
    const byErrorRoute = index.requestsByRoute.get(error.route)
    if (byErrorRoute) sources.push(byErrorRoute)
  }
  const bySpanRoute = index.requestsBySpanRoute.get(target)
  if (bySpanRoute) sources.push(bySpanRoute)
  let best: NearestRequest | null = null
  for (const source of sources) {
    const list = error.method
      ? (source.byMethod.get(error.method) ?? [])
      : source.byTimestamp
    const candidate = nearestRequestByTimestamp(
      list,
      error.timestamp,
      ERROR_TRACE_CORRELATION_WINDOW_MS,
      index.requestOrder,
    )
    if (
      candidate &&
      (!best ||
        candidate.distance < best.distance ||
        (candidate.distance === best.distance && candidate.order < best.order))
    ) {
      best = candidate
    }
  }
  return best?.traceId ?? null
}

export function buildTraceIndex(
  spans: Iterable<StackNextSpan>,
  errors: Iterable<StackNextError>,
  queries: Iterable<StackNextDatabaseQuery>,
  slowRequestMs: number,
  isPinned: (traceId: string) => boolean,
): TraceIndexEntry {
  const spansByTraceMap = spansByTrace(spans)
  const errorsByTraceMap = errorsByTrace(errors)
  const queriesByTraceMap = queriesByTrace(queries)
  const traceIds = new Set([
    ...spansByTraceMap.keys(),
    ...errorsByTraceMap.keys(),
    ...queriesByTraceMap.keys(),
  ])
  const buckets = new Map<string, TraceBucket>()
  const requests = new Map<string, RequestSummary>()
  const requestsByRoute = new Map<string, RequestSummary[]>()
  const requestsBySpanRoute = new Map<string, RequestSummary[]>()
  const requestOrder = new Map<string, number>()
  for (const traceId of traceIds) {
    const spans = spansByTraceMap.get(traceId) ?? []
    const errors = errorsByTraceMap.get(traceId) ?? []
    const queries = queriesByTraceMap.get(traceId) ?? []
    const { request, rootSpan: builtRoot } = buildRequest(
      traceId,
      spans,
      errors,
      queries,
      slowRequestMs,
      isPinned,
    )
    if (request) {
      requestOrder.set(traceId, requests.size)
      requests.set(traceId, request)
      if (request.route) {
        const routed = requestsByRoute.get(request.route)
        if (routed) routed.push(request)
        else requestsByRoute.set(request.route, [request])
      }
    }
    if (request) {
      const spanRoutes = new Set<string>()
      for (const span of spans) {
        if (span.route) spanRoutes.add(span.route)
      }
      for (const route of spanRoutes) {
        const routed = requestsBySpanRoute.get(route)
        if (routed) routed.push(request)
        else requestsBySpanRoute.set(route, [request])
      }
    }
    const first = spans[0]
    const startTime = first?.startTime ?? errors[0]?.timestamp ?? 0
    let endTime = startTime
    for (const span of spans) {
      if (span.endTime > endTime) endTime = span.endTime
    }
    buckets.set(traceId, {
      traceId,
      spans,
      errors,
      queries,
      request,
      startTime,
      endTime,
      rootSpan: builtRoot ?? first,
      failed:
        request?.failed === true ||
        errors.length > 0 ||
        spans.some((span) => span.status === 'error'),
    })
  }
  const sortedSpans: StackNextSpan[] = []
  for (const list of spansByTraceMap.values()) sortedSpans.push(...list)
  sortedSpans.sort(byStartAscending)
  const entry: TraceIndexEntry = {
    buckets,
    requests,
    sortedSpans,
    requestsByRoute: finalizeRoutedRequests(requestsByRoute, requestOrder),
    requestsBySpanRoute: finalizeRoutedRequests(requestsBySpanRoute, requestOrder),
    requestOrder,
  }
  return entry}
