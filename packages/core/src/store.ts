import {
  DEFAULT_MAX_SPANS,
  DEFAULT_RETENTION_MS,
  DEFAULT_SLOW_REQUEST_MS,
} from './config.js'
import { normalizeDatabaseQuery, normalizeError, normalizeSpan } from './normalize.js'
import type { CoverageEvidence } from './coverage.js'
import type { DiagnosticSnapshot } from './diagnostics.js'
import type {
  DatabaseFilters,
  DatabaseQueryListItem,
  ErrorFilters,
  ErrorGroup,
  ErrorListItem,
  StackNextDatabaseQuery,
  StackNextError,
  StackNextIngestEnvelope,
  StackNextSpan,
  PageResult,
  RequestFilters,
  RequestSummary,
  StoreSummary,
  TraceDetail,
  TraceListResult,
} from './types.js'
import {
  buildTraceIndex,
  byStartAscending,
  MAX_INDEX_CACHE_ENTRIES,
  type TraceIndexEntry,
} from './store-index.js'
import {
  SUMMARY_TOP_COUNT,
  buildDiagnosticSnapshot,
  buildTraceDetail,
  computeCoverageEvidence,
  computeStoreSummary,
  getErrorFromMaps,
  listDatabaseQueriesFromMaps,
  listErrorsFromMaps,
  paginateTraces,
  recentErrorsList,
} from './store-reads.js'

export { ERROR_TRACE_CORRELATION_WINDOW_MS } from './store-index.js'

interface TelemetryStoreOptions {
  maxSpans?: number
  retentionMs?: number
  now?: () => number
}

interface StoreStats {
  spansReceived: number
  errorsReceived: number
  databaseQueriesReceived: number
  dropped: {
    capacity: number
    retention: number
  }
  limits: {
    maxSpans: number
    maxErrors: number
    maxDatabaseQueries: number
    retentionMs: number
    maxPinnedTraces: number
  }
  pinned: number
  pinnedDrops: number
}

/** Hard cap on manually pinned traces so pinning cannot grow the store without bound. */
export const MAX_PINNED_TRACES = 50
/** Derived per-kind caps are clamped to these documented bounds. */
const MIN_DERIVED_CAP = 100
const MAX_ERRORS_CAP = 1_000
const MAX_DATABASE_QUERIES_CAP = 2_000

export class TelemetryStore {
  readonly maxSpans: number
  readonly maxErrors: number
  readonly maxDatabaseQueries: number
  readonly retentionMs: number

  private readonly now: () => number
  // Map insertion order is the oldest-first eviction order; re-inserting a
  // key moves it to the newest position. No parallel order arrays to splice.
  private readonly spans = new Map<string, StackNextSpan>()
  private readonly errors = new Map<string, StackNextError>()
  private readonly queries = new Map<string, StackNextDatabaseQuery>()
  /** Live record count per trace id (spans + errors + queries). */
  private readonly traceRefCounts = new Map<string, number>()

  private spansReceived = 0
  private errorsReceived = 0
  private databaseQueriesReceived = 0
  private droppedCapacity = 0
  private droppedRetention = 0
  private revision = 0
  /** Newest-first, bounded list of trace ids excluded from retention/capacity drops. */
  private readonly pinned: string[] = []
  private pinnedDrops = 0

  /**
   * Read-side caches keyed by `revision`. They are never exposed for mutation
   * and are dropped when stored telemetry changes. Internal reads use the
   * default 500 ms threshold while summaries use the configured one, so a
   * bounded number of slow-request variants is retained per revision.
   */
  private indexCache: {
    revision: number
    bySlowRequestMs: Map<number, TraceIndexEntry>
  } = { revision: -1, bySlowRequestMs: new Map() }
  private summaryCache: {
    revision: number
    slowRequestMs: number
    value: StoreSummary
  } | null = null
  private coverageCache: {
    revision: number
    value: CoverageEvidence
  } | null = null

  constructor(options: TelemetryStoreOptions = {}) {
    this.maxSpans = options.maxSpans ?? DEFAULT_MAX_SPANS
    this.retentionMs = options.retentionMs ?? DEFAULT_RETENTION_MS
    this.maxErrors = Math.max(
      MIN_DERIVED_CAP,
      Math.min(MAX_ERRORS_CAP, Math.floor(this.maxSpans / 5)),
    )
    this.maxDatabaseQueries = Math.max(
      MIN_DERIVED_CAP,
      Math.min(MAX_DATABASE_QUERIES_CAP, Math.floor(this.maxSpans / 2)),
    )
    this.now = options.now ?? Date.now
  }

  ingest(envelope: StackNextIngestEnvelope, receivedAt = this.now()): void {
    this.prune(receivedAt)
    for (const span of envelope.spans) {
      this.insertSpan(normalizeSpan(span, receivedAt))
      this.spansReceived += 1
    }
    for (const error of envelope.errors) {
      this.insertError(normalizeError(error, receivedAt))
      this.errorsReceived += 1
    }
    for (const query of envelope.databaseQueries) {
      this.insertQuery(normalizeDatabaseQuery(query, receivedAt))
      this.databaseQueriesReceived += 1
    }
    const removed = this.enforceCapacity()
    if (
      removed > 0 ||
      envelope.spans.length > 0 ||
      envelope.errors.length > 0 ||
      envelope.databaseQueries.length > 0
    ) {
      this.advanceRevision()
    }
  }

  private advanceRevision(): void {
    this.revision += 1
    this.indexCache = { revision: this.revision, bySlowRequestMs: new Map() }
    this.summaryCache = null
    this.coverageCache = null
  }

  private trackTrace(traceId: string | null | undefined): void {
    if (!traceId) return
    this.traceRefCounts.set(traceId, (this.traceRefCounts.get(traceId) ?? 0) + 1)
  }

  private untrackTrace(traceId: string | null | undefined): void {
    if (!traceId) return
    const count = this.traceRefCounts.get(traceId)
    if (count === undefined) return
    if (count <= 1) this.traceRefCounts.delete(traceId)
    else this.traceRefCounts.set(traceId, count - 1)
  }

  private hasTraceData(traceId: string): boolean {
    return this.traceRefCounts.has(traceId)
  }

  private insertSpan(span: StackNextSpan): void {
    const key = `${span.traceId}:${span.spanId}`
    if (this.spans.has(key)) {
      // Replacement refreshes recency (delete + set moves the key to the
      // newest position) without changing the trace's record count.
      this.spans.delete(key)
    } else {
      this.trackTrace(span.traceId)
    }
    this.spans.set(key, span)
  }

  private insertError(error: StackNextError): void {
    if (this.errors.has(error.id)) return
    this.errors.set(error.id, error)
    this.trackTrace(error.traceId)
  }

  private insertQuery(query: StackNextDatabaseQuery): void {
    if (this.queries.has(query.id)) return
    this.queries.set(query.id, query)
    this.trackTrace(query.traceId)
  }

  /** Monotonic counter that changes whenever stored telemetry changes. */
  get storeRevision(): number {
    return this.revision
  }

  prune(now = this.now()): void {
    const cutoff = now - this.retentionMs
    let removed = 0
    removed += this.trimExpired(
      this.spans,
      (span) => span.receivedAt,
      (span) => span.traceId,
      cutoff,
    )
    removed += this.trimExpired(
      this.errors,
      (error) => error.receivedAt,
      (error) => error.traceId ?? null,
      cutoff,
    )
    removed += this.trimExpired(
      this.queries,
      (query) => query.receivedAt,
      (query) => query.traceId ?? null,
      cutoff,
    )
    if (removed > 0) this.advanceRevision()
  }

  private trimExpired<T>(
    map: Map<string, T>,
    receivedAt: (value: T) => number,
    traceIdOf: (value: T) => string | null,
    cutoff: number,
  ): number {
    // Map iteration is oldest-first. Pinned records are skipped in place;
    // the first non-expired, non-pinned record ends the scan.
    const expired: Array<[string, T]> = []
    for (const [key, value] of map) {
      const traceId = traceIdOf(value)
      if (traceId && this.pinned.includes(traceId)) continue
      if (receivedAt(value) > cutoff) break
      expired.push([key, value])
    }
    let removed = 0
    for (const [key, value] of expired) {
      map.delete(key)
      this.droppedRetention += 1
      removed += 1
      const traceId = traceIdOf(value)
      this.untrackTrace(traceId)
      if (traceId) this.unpinIfEmpty(traceId)
    }
    return removed
  }

  /**
   * Pins a trace so its records survive retention and capacity eviction. The
   * pin registry is bounded and newest-first; pinning an unknown trace is a
   * no-op. Pinned state is metadata only — it never changes captured fields.
   */
  pin(traceId: string, now = this.now()): boolean {
    if (typeof traceId !== 'string' || !/^[0-9a-f]{32}$/i.test(traceId)) return false
    if (!this.hasTraceData(traceId)) return false
    const existing = this.pinned.indexOf(traceId)
    if (existing >= 0) this.pinned.splice(existing, 1)
    this.pinned.unshift(traceId)
    while (this.pinned.length > MAX_PINNED_TRACES) {
      this.pinned.pop()
      this.pinnedDrops += 1
    }
    // Refresh retention so a pinned trace is not immediately pruned.
    this.prune(now)
    this.advanceRevision()
    return true
  }

  /**
   * Batch auto-pin of trace ids behind interesting findings. Pinning is
   * metadata-only and does not change captured telemetry, so this deliberately
   * does not advance the revision — that keeps the diagnostic report cache
   * stable when auto-pin runs as part of report generation.
   */
  autoPinInteresting(traceIds: readonly string[]): number {
    let added = 0
    for (const traceId of traceIds) {
      if (typeof traceId !== 'string' || !/^[0-9a-f]{32}$/i.test(traceId)) continue
      if (this.pinned.includes(traceId)) continue
      if (!this.hasTraceData(traceId)) continue
      this.pinned.unshift(traceId)
      added += 1
    }
    while (this.pinned.length > MAX_PINNED_TRACES) {
      this.pinned.pop()
      this.pinnedDrops += 1
    }
    return added
  }

  unpin(traceId: string): boolean {
    const index = this.pinned.indexOf(traceId)
    if (index < 0) return false
    this.pinned.splice(index, 1)
    this.advanceRevision()
    return true
  }

  isPinned(traceId: string): boolean {
    return this.pinned.includes(traceId)
  }

  get pinnedTraceIds(): readonly string[] {
    return [...this.pinned]
  }

  get pinnedDropCount(): number {
    return this.pinnedDrops
  }

  private enforceCapacity(): number {
    let removed = 0
    removed += this.capacityFor(this.spans, this.maxSpans, (value) => value.traceId)
    removed += this.capacityFor(this.errors, this.maxErrors, (value) => value.traceId ?? null)
    removed += this.capacityFor(
      this.queries,
      this.maxDatabaseQueries,
      (value) => value.traceId ?? null,
    )
    return removed
  }

  private capacityFor<T>(
    map: Map<string, T>,
    maximum: number,
    traceIdOf: (value: T) => string | null,
  ): number {
    let removed = 0
    while (map.size > maximum) {
      // Oldest-first: evict the first record whose trace is not pinned. If
      // every record is pinned, the cap still wins: evict the oldest pin.
      let victimKey: string | undefined
      let victimValue: T | undefined
      let firstKey: string | undefined
      let firstValue: T | undefined
      for (const [key, value] of map) {
        if (firstKey === undefined) {
          firstKey = key
          firstValue = value
        }
        const traceId = traceIdOf(value)
        if (!traceId || !this.pinned.includes(traceId)) {
          victimKey = key
          victimValue = value
          break
        }
      }
      victimKey ??= firstKey
      victimValue ??= firstValue
      if (victimKey === undefined || victimValue === undefined) break
      map.delete(victimKey)
      const traceId = traceIdOf(victimValue)
      this.untrackTrace(traceId)
      if (traceId) this.unpinIfEmpty(traceId)
      this.droppedCapacity += 1
      removed += 1
    }
    return removed
  }

  private unpinIfEmpty(traceId: string): void {
    if (this.hasTraceData(traceId)) return
    const index = this.pinned.indexOf(traceId)
    if (index >= 0) this.pinned.splice(index, 1)
  }

  getStats(): StoreStats {
    return {
      spansReceived: this.spansReceived,
      errorsReceived: this.errorsReceived,
      databaseQueriesReceived: this.databaseQueriesReceived,
      dropped: {
        capacity: this.droppedCapacity,
        retention: this.droppedRetention,
      },
      limits: {
        maxSpans: this.maxSpans,
        maxErrors: this.maxErrors,
        maxDatabaseQueries: this.maxDatabaseQueries,
        retentionMs: this.retentionMs,
        maxPinnedTraces: MAX_PINNED_TRACES,
      },
      pinned: this.pinned.length,
      pinnedDrops: this.pinnedDrops,
    }
  }

  get spanCount(): number {
    return this.spans.size
  }

  get errorCount(): number {
    return this.errors.size
  }

  get databaseQueryCount(): number {
    return this.queries.size
  }

  private traceIndex(slowRequestMs: number): TraceIndexEntry {
    if (this.indexCache.revision !== this.revision) {
      this.indexCache = { revision: this.revision, bySlowRequestMs: new Map() }
    }
    const cached = this.indexCache.bySlowRequestMs.get(slowRequestMs)
    if (cached) {
      // Refresh insertion order so the least recently used variant is evicted.
      this.indexCache.bySlowRequestMs.delete(slowRequestMs)
      this.indexCache.bySlowRequestMs.set(slowRequestMs, cached)
      return cached
    }
    const entry = buildTraceIndex(
      this.spans.values(),
      this.errors.values(),
      this.queries.values(),
      slowRequestMs,
      (traceId) => this.isPinned(traceId),
    )
    this.indexCache.bySlowRequestMs.set(slowRequestMs, entry)
    while (this.indexCache.bySlowRequestMs.size > MAX_INDEX_CACHE_ENTRIES) {
      const oldest = this.indexCache.bySlowRequestMs.keys().next().value
      if (oldest === undefined) break
      this.indexCache.bySlowRequestMs.delete(oldest)
    }
    return entry
  }

  listRequests(
    filters: RequestFilters = {},
    slowRequestMs = DEFAULT_SLOW_REQUEST_MS,
  ): PageResult<RequestSummary> {
    const page = this.listTracePage({ ...filters, httpOnly: true }, slowRequestMs, true)
    const items = page.items
      .map((trace) => trace.request)
      .filter((request): request is RequestSummary => request !== null)
    return { items, total: page.total, limit: page.limit, offset: page.offset }
  }

  listTraces(filters: RequestFilters = {}, slowRequestMs = DEFAULT_SLOW_REQUEST_MS): TraceListResult {
    return this.listTracePage(filters, slowRequestMs)
  }

  private listTracePage(
    filters: RequestFilters,
    slowRequestMs: number,
    requestDurations = false,
  ): TraceListResult {
    this.prune()
    return paginateTraces(this.traceIndex(slowRequestMs).buckets, filters, requestDurations)
  }

  getTrace(traceId: string, slowRequestMs = DEFAULT_SLOW_REQUEST_MS): TraceDetail | null {
    this.prune()
    const bucket = this.traceIndex(slowRequestMs).buckets.get(traceId)
    if (!bucket) return null
    return buildTraceDetail(bucket, traceId, this.isPinned(traceId))
  }

  listErrors(filters: ErrorFilters = {}): PageResult<ErrorListItem> & { groups: ErrorGroup[] } {
    this.prune()
    return listErrorsFromMaps(
      this.errors.values(),
      this.traceIndex(DEFAULT_SLOW_REQUEST_MS),
      filters,
    )
  }

  getError(id: string, slowRequestMs = DEFAULT_SLOW_REQUEST_MS): {
    error: ErrorListItem
    trace: TraceDetail | null
  } | null {
    this.prune()
    return getErrorFromMaps(this.errors, this.traceIndex(slowRequestMs), id, (traceId) =>
      this.getTrace(traceId, slowRequestMs),
    )
  }

  listDatabaseQueries(filters: DatabaseFilters = {}): PageResult<DatabaseQueryListItem> {
    this.prune()
    return listDatabaseQueriesFromMaps(
      this.queries.values(),
      this.traceIndex(DEFAULT_SLOW_REQUEST_MS).requests,
      filters,
    )
  }

  summary(slowRequestMs = DEFAULT_SLOW_REQUEST_MS): StoreSummary {
    this.prune()
    const cached = this.summaryCache
    if (
      cached &&
      cached.revision === this.revision &&
      cached.slowRequestMs === slowRequestMs
    ) {
      return cached.value
    }
    const index = this.traceIndex(slowRequestMs)
    const result = computeStoreSummary({
      index,
      spans: this.spans.values(),
      errors: this.errors.values(),
      queries: this.queries.values(),
      counts: {
        spans: this.spans.size,
        errors: this.errors.size,
        queries: this.queries.size,
      },
      recentErrors: recentErrorsList(this.errors.values(), index, SUMMARY_TOP_COUNT),
    })
    this.summaryCache = {
      revision: this.revision,
      slowRequestMs,
      value: result,
    }
    return result
  }

  /**
   * Returns the newest error groups, capped at `limit` groups. `listErrors`
   * applies its limit to error rows, not groups, so the groups are sliced here.
   */
  getErrorGroups(limit = 200): ErrorGroup[] {
    const maximum = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : 0
    if (maximum === 0) return []
    return this.listErrors({ limit: 1 }).groups.slice(0, maximum)
  }

  /**
   * Aggregates evidence for instrumentation coverage. This deliberately reads
   * only the current in-memory retention window and never invents features.
   */
  getCoverageEvidence(): CoverageEvidence {
    this.prune()
    const cached = this.coverageCache
    if (cached && cached.revision === this.revision) return cached.value
    const index = this.traceIndex(DEFAULT_SLOW_REQUEST_MS)
    const result = computeCoverageEvidence({
      spans: this.spans.values(),
      errors: this.errors.values(),
      queries: this.queries.values(),
      counts: { errors: this.errors.size, queries: this.queries.size },
      requestCount: index.requests.size,
      retentionMs: this.retentionMs,
    })
    this.coverageCache = { revision: this.revision, value: result }
    return result
  }

  /**
   * Returns a consistent, read-only view for the diagnostics engine. The
   * revision lets the collector cache reports without recomputing them on
   * every dashboard poll.
   */
  getDiagnosticSnapshot(slowRequestMs = DEFAULT_SLOW_REQUEST_MS): DiagnosticSnapshot {
    this.prune()
    return buildDiagnosticSnapshot({
      index: this.traceIndex(slowRequestMs),
      errors: this.errors.values(),
      queries: this.queries.values(),
      revision: this.revision,
      retentionMs: this.retentionMs,
    })
  }

  exportAll(): {
    spans: StackNextSpan[]
    errors: StackNextError[]
    databaseQueries: StackNextDatabaseQuery[]
    stats: StoreStats
  } {
    this.prune()
    return {
      spans: [...this.spans.values()].sort(byStartAscending),
      errors: [...this.errors.values()].sort((a, b) => a.timestamp - b.timestamp),
      databaseQueries: [...this.queries.values()].sort((a, b) => a.timestamp - b.timestamp),
      stats: this.getStats(),
    }
  }

  clear(): void {
    const hadData =
      this.spans.size > 0 || this.errors.size > 0 || this.queries.size > 0
    this.spans.clear()
    this.errors.clear()
    this.queries.clear()
    this.traceRefCounts.clear()
    this.pinned.length = 0
    if (hadData) this.advanceRevision()
  }

  /**
   * Loads already-normalized records into this store. Used only for detached
   * snapshot views; live ingestion must go through ingest().
   */
  restore(data: {
    spans: StackNextSpan[]
    errors: StackNextError[]
    databaseQueries: StackNextDatabaseQuery[]
  }): void {
    this.clear()
    for (const span of data.spans) {
      const key = `${span.traceId}:${span.spanId}`
      if (this.spans.has(key)) this.spans.delete(key)
      else this.trackTrace(span.traceId)
      this.spans.set(key, span)
    }
    for (const error of data.errors) {
      if (this.errors.has(error.id)) continue
      this.errors.set(error.id, error)
      this.trackTrace(error.traceId)
    }
    for (const query of data.databaseQueries) {
      if (this.queries.has(query.id)) continue
      this.queries.set(query.id, query)
      this.trackTrace(query.traceId)
    }
    this.spansReceived = data.spans.length
    this.errorsReceived = data.errors.length
    this.databaseQueriesReceived = data.databaseQueries.length
    this.droppedCapacity = 0
    this.droppedRetention = 0
    this.advanceRevision()
  }
}
