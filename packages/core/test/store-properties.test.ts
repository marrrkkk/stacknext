import { describe, expect, it } from 'vitest'
import type {
  StackNextDatabaseQueryInput,
  StackNextErrorInput,
  StackNextIngestEnvelope,
  StackNextSpanInput,
} from '../src/index.js'
import { TelemetryStore } from '../src/index.js'
import { chance, hexId, int, mulberry32, pick } from './property-support.js'

/**
 * Property suite for TelemetryStore. Historical regressions covered here:
 * - a692f9b: revision bumps that left stale summary/coverage/index caches
 *   serving pre-mutation reads;
 * - 33b4a66: per-threshold trace-index confusion and unbounded variants;
 * plus the documented bounds/accounting/pinning contract (boundaries.md),
 * checked against an independent shadow model and a brute-force oracle
 * for error-trace correlation.
 */

const INSTANCE = {
  instanceId: 'props',
  serviceName: 'props-app',
  projectName: 'props-app',
  sdkVersion: '0.0.0',
  runtime: 'nodejs' as const,
}

function pad(value: number, length: number): string {
  return value.toString(16).padStart(length, '0')
}

/* ------------------------------------------------------------------ */
/* Shadow model: the documented store contract, written independently */
/* ------------------------------------------------------------------ */

interface ModelRecord {
  traceId: string | null
  receivedAt: number
}

class StoreModel {
  spans: Array<ModelRecord & { key: string }> = []
  errors: Array<ModelRecord & { id: string }> = []
  queries: Array<ModelRecord & { id: string }> = []
  pinned: string[] = []
  droppedCapacity = 0
  droppedRetention = 0
  pinnedDrops = 0
  spansReceived = 0
  errorsReceived = 0
  queriesReceived = 0

  constructor(
    readonly maxSpans: number,
    readonly retentionMs: number,
  ) {}

  get maxErrors(): number {
    return Math.max(100, Math.min(1_000, Math.floor(this.maxSpans / 5)))
  }

  get maxQueries(): number {
    return Math.max(100, Math.min(2_000, Math.floor(this.maxSpans / 2)))
  }

  hasTrace(traceId: string): boolean {
    return (
      this.spans.some((r) => r.traceId === traceId) ||
      this.errors.some((r) => r.traceId === traceId) ||
      this.queries.some((r) => r.traceId === traceId)
    )
  }

  private unpinIfEmpty(traceId: string | null): void {
    if (traceId && !this.hasTrace(traceId)) {
      this.pinned = this.pinned.filter((id) => id !== traceId)
    }
  }

  prune(now: number): void {
    const cutoff = now - this.retentionMs
    const trim = (list: ModelRecord[]): void => {
      let index = 0
      while (index < list.length) {
        const record = list[index]!
        if (record.traceId && this.pinned.includes(record.traceId)) {
          index += 1
          continue
        }
        if (record.receivedAt > cutoff) break
        list.splice(index, 1)
        this.droppedRetention += 1
        this.unpinIfEmpty(record.traceId)
      }
    }
    trim(this.spans)
    trim(this.errors)
    trim(this.queries)
  }

  pin(traceId: string, now: number): boolean {
    if (!/^[0-9a-f]{32}$/i.test(traceId) || !this.hasTrace(traceId)) return false
    this.pinned = [traceId, ...this.pinned.filter((id) => id !== traceId)]
    while (this.pinned.length > 50) {
      this.pinned.pop()
      this.pinnedDrops += 1
    }
    this.prune(now)
    return true
  }

  unpin(traceId: string): boolean {
    const index = this.pinned.indexOf(traceId)
    if (index < 0) return false
    this.pinned.splice(index, 1)
    return true
  }

  ingest(envelope: StackNextIngestEnvelope, receivedAt: number): void {
    this.prune(receivedAt)
    for (const span of envelope.spans) {
      const key = `${span.traceId}:${span.spanId}`
      const existing = this.spans.findIndex((r) => r.key === key)
      if (existing >= 0) this.spans.splice(existing, 1)
      this.spans.push({ key, traceId: span.traceId, receivedAt })
      this.spansReceived += 1
    }
    for (const error of envelope.errors) {
      if (!this.errors.some((r) => r.id === error.id)) {
        this.errors.push({ id: error.id, traceId: error.traceId ?? null, receivedAt })
      }
      this.errorsReceived += 1
    }
    for (const query of envelope.databaseQueries) {
      if (!this.queries.some((r) => r.id === query.id)) {
        this.queries.push({ id: query.id, traceId: query.traceId ?? null, receivedAt })
      }
      this.queriesReceived += 1
    }
    const capacity = (list: ModelRecord[], maximum: number): void => {
      while (list.length > maximum) {
        let index = list.findIndex(
          (r) => !r.traceId || !this.pinned.includes(r.traceId),
        )
        if (index < 0) index = 0
        const [record] = list.splice(index, 1)
        this.droppedCapacity += 1
        this.unpinIfEmpty(record!.traceId)
      }
    }
    capacity(this.spans, this.maxSpans)
    capacity(this.errors, this.maxErrors)
    capacity(this.queries, this.maxQueries)
  }
}

/* ------------------------------------------------------------------ */
/* Generators                                                         */
/* ------------------------------------------------------------------ */

const ROUTES = ['/a', '/b/[id]', '/shared'] as const
const METHODS = ['GET', 'POST'] as const

function randomSpan(
  rng: () => number,
  traceId: string,
  slot: number,
  now: number,
): StackNextSpanInput {
  const root = slot === 0
  const startTime = now - int(rng, 0, 400)
  return {
    traceId,
    spanId: pad(slot + 1, 16),
    ...(root ? {} : { parentSpanId: pad(1, 16) }),
    name: root ? `${pick(rng, METHODS)} ${pick(rng, ROUTES)}` : 'render route',
    kind: root ? 'server' : 'internal',
    startTime,
    endTime: startTime + int(rng, 1, 50),
    durationMs: int(rng, 1, 50),
    status: 'ok',
    serviceName: 'props-app',
    ...(root
      ? {
          route: pick(rng, ROUTES),
          method: pick(rng, METHODS),
          statusCode: 200,
          nextSpanType: 'BaseServer.handleRequest',
        }
      : {}),
    attributes: {},
    events: [],
    resource: { 'service.name': 'props-app' },
  }
}

function randomError(rng: () => number, idSlot: number, traceId: string | null): StackNextErrorInput {
  return {
    id: `err-${idSlot}`,
    message: pick(rng, ['boom', 'kapow', 'boom']) ,
    name: 'Error',
    timestamp: int(rng, 900_000, 1_100_000),
    route: pick(rng, ROUTES),
    ...(traceId ? { traceId } : {}),
    attributes: {},
  }
}

function randomQuery(rng: () => number, idSlot: number, traceId: string | null): StackNextDatabaseQueryInput {
  return {
    id: `q-${idSlot}`,
    ...(traceId ? { traceId } : {}),
    timestamp: int(rng, 900_000, 1_100_000),
    durationMs: 1,
    sql: 'select 1',
    databaseSystem: 'sqlite',
    operation: 'SELECT',
    success: true,
    source: 'drizzle',
    attributes: {},
  }
}

/* ------------------------------------------------------------------ */
/* Model differential                                                 */
/* ------------------------------------------------------------------ */

describe('TelemetryStore model differential (property)', () => {
  it('matches the shadow model under random ingest/prune/pin sequences', () => {
    for (let seed = 1; seed <= 24; seed += 1) {
      const rng = mulberry32(seed * 6151)
      const retentionMs = 1_000
      let now = 1_000_000
      const store = new TelemetryStore({ maxSpans: 100, retentionMs, now: () => now })
      const model = new StoreModel(100, retentionMs)
      const tracePool = Array.from({ length: 10 }, () => hexId(rng, 32))
      let lastRevision = store.storeRevision

      const check = (label: string): void => {
        const stats = store.getStats()
        expect(store.spanCount, `${label} seed=${seed}`).toBe(model.spans.length)
        expect(store.errorCount).toBe(model.errors.length)
        expect(store.databaseQueryCount).toBe(model.queries.length)
        expect(stats.dropped.capacity).toBe(model.droppedCapacity)
        expect(stats.dropped.retention).toBe(model.droppedRetention)
        expect(stats.spansReceived).toBe(model.spansReceived)
        expect(stats.errorsReceived).toBe(model.errorsReceived)
        expect(stats.databaseQueriesReceived).toBe(model.queriesReceived)
        expect(store.pinnedTraceIds).toEqual(model.pinned)
        expect(stats.pinnedDrops).toBe(model.pinnedDrops)
        expect(store.storeRevision).toBeGreaterThanOrEqual(lastRevision)
        lastRevision = store.storeRevision
      }

      for (let op = 0; op < 70; op += 1) {
        const roll = rng()
        if (roll < 0.68) {
          now += int(rng, 0, 300)
          const spans: StackNextSpanInput[] = []
          const errors: StackNextErrorInput[] = []
          const queries: StackNextDatabaseQueryInput[] = []
          const spanCount = int(rng, 1, 7)
          for (let i = 0; i < spanCount; i += 1) {
            spans.push(randomSpan(rng, pick(rng, tracePool), int(rng, 0, 5), now))
          }
          for (let i = 0, n = int(rng, 0, 3); i < n; i += 1) {
            errors.push(
              randomError(rng, int(rng, 0, 5), chance(rng, 0.7) ? pick(rng, tracePool) : null),
            )
          }
          for (let i = 0, n = int(rng, 0, 3); i < n; i += 1) {
            queries.push(
              randomQuery(rng, int(rng, 0, 5), chance(rng, 0.7) ? pick(rng, tracePool) : null),
            )
          }
          const envelope: StackNextIngestEnvelope = {
            version: 1,
            instance: INSTANCE,
            spans,
            errors,
            databaseQueries: queries,
          }
          store.ingest(envelope, now)
          model.ingest(envelope, now)
        } else if (roll < 0.83) {
          now += int(rng, 0, 2_500)
          store.prune(now)
          model.prune(now)
        } else if (roll < 0.93) {
          const traceId = chance(rng, 0.85) ? pick(rng, tracePool) : hexId(rng, 32)
          expect(store.pin(traceId, now), `pin seed=${seed} op=${op}`).toBe(model.pin(traceId, now))
        } else {
          const traceId = pick(rng, tracePool)
          expect(store.unpin(traceId)).toBe(model.unpin(traceId))
        }
        check(`op=${op}`)
      }
    }
  })

  it('never exceeds capacity bounds and accounts every received span', () => {
    const rng = mulberry32(4242)
    let now = 1_000_000
    const store = new TelemetryStore({ maxSpans: 150, retentionMs: 600_000, now: () => now })
    const tracePool = Array.from({ length: 6 }, () => hexId(rng, 32))
    let slot = 0
    for (let batch = 0; batch < 40; batch += 1) {
      now += 10
      const spans: StackNextSpanInput[] = []
      for (let i = 0; i < 11; i += 1) {
        slot += 1
        const traceId = pick(rng, tracePool)
        spans.push({
          ...randomSpan(rng, traceId, 0, now),
          spanId: pad(slot, 16),
        })
      }
      store.ingest({ version: 1, instance: INSTANCE, spans, errors: [], databaseQueries: [] }, now)
      const stats = store.getStats()
      expect(store.spanCount).toBeLessThanOrEqual(store.maxSpans)
      // No duplicates and no retention losses in this regime:
      // received == stored + capacity drops, exactly.
      expect(stats.spansReceived).toBe(store.spanCount + stats.dropped.capacity)
      expect(stats.dropped.retention).toBe(0)
    }
  })

  it('caps pins at MAX_PINNED_TRACES with newest-first order and drop accounting', () => {
    const store = new TelemetryStore({ now: () => 1_000 })
    const traces = Array.from({ length: 60 }, (_, i) => pad(i + 1, 32))
    for (const traceId of traces) {
      store.ingest(
        {
          version: 1,
          instance: INSTANCE,
          spans: [randomSpan(mulberry32(1), traceId, 0, 1_000)],
          errors: [],
          databaseQueries: [],
        },
        1_000,
      )
      expect(store.pin(traceId, 1_000)).toBe(true)
    }
    expect(store.pinnedTraceIds).toHaveLength(50)
    expect(store.pinnedTraceIds[0]).toBe(traces[59])
    expect(store.getStats().pinnedDrops).toBe(10)
    expect(store.pin(pad(999, 32), 1_000)).toBe(false)
    expect(store.pin('not-hex', 1_000)).toBe(false)
  })
})

/* ------------------------------------------------------------------ */
/* Cache freshness (a692f9b) and threshold correctness (33b4a66)      */
/* ------------------------------------------------------------------ */

describe('TelemetryStore cache freshness and thresholds (property)', () => {
  it('reads always reflect the latest mutation (no stale caches)', () => {
    const rng = mulberry32(777)
    let now = 1_000_000
    const store = new TelemetryStore({ retentionMs: 5_000, now: () => now })
    const tracePool = Array.from({ length: 8 }, () => hexId(rng, 32))
    let slot = 100
    for (let step = 0; step < 30; step += 1) {
      now += int(rng, 0, 400)
      slot += 1
      const traceId = pick(rng, tracePool)
      store.ingest(
        {
          version: 1,
          instance: INSTANCE,
          spans: [{ ...randomSpan(rng, traceId, 0, now), spanId: pad(slot, 16) }],
          errors: [],
          databaseQueries: [],
        },
        now,
      )
      const summary = store.summary()
      const listed = store.listRequests({ limit: 200 })
      expect(summary.totalRequests).toBe(listed.total)
      expect(summary.spanCount).toBe(store.spanCount)
      expect(store.getDiagnosticSnapshot().spans).toHaveLength(store.spanCount)
    }
    store.clear()
    expect(store.summary().totalRequests).toBe(0)
    expect(store.listTraces({}).total).toBe(0)
  })

  it('slow flags stay correct under interleaved thresholds beyond cache capacity', () => {
    const rng = mulberry32(31337)
    const store = new TelemetryStore({ now: () => 2_000_000 })
    const durations: number[] = []
    for (let trace = 0; trace < 30; trace += 1) {
      const duration = int(rng, 1, 6_000)
      durations.push(duration)
      const traceId = pad(trace + 1, 32)
      store.ingest(
        {
          version: 1,
          instance: INSTANCE,
          spans: [
            {
              ...randomSpan(rng, traceId, 0, 1_000_000 + trace * 10_000),
              durationMs: duration,
              endTime: 1_000_000 + trace * 10_000 + duration,
            },
          ],
          errors: [],
          databaseQueries: [],
        },
        2_000_000,
      )
    }
    const thresholds = [1, 100, 500, 5_000, 999_999, 250]
    for (let round = 0; round < 4; round += 1) {
      for (const threshold of thresholds) {
        const summary = store.summary(threshold)
        const expectedSlow = durations.filter((d) => d >= threshold).length
        expect(summary.slowRequests, `thr=${threshold}`).toBe(expectedSlow)
        const requests = store.listRequests({ limit: 200 }, threshold).items
        for (const request of requests) {
          expect(request.slow).toBe((request.durationMs ?? 0) >= threshold)
        }
        expect(store.listRequests({ limit: 200, slow: true }, threshold).total).toBe(expectedSlow)
      }
    }
  })

  it('getErrorGroups returns exactly the capped prefix of grouped errors', () => {
    const rng = mulberry32(99)
    const store = new TelemetryStore({ now: () => 2_000_000 })
    const errors: StackNextErrorInput[] = []
    for (let i = 0; i < 40; i += 1) {
      errors.push({
        id: `ge-${i}`,
        message: pick(rng, ['alpha', 'beta', 'gamma']),
        name: 'Error',
        timestamp: 1_000_000 + i * 100,
        route: pick(rng, ROUTES),
        attributes: {},
      })
    }
    store.ingest({ version: 1, instance: INSTANCE, spans: [], errors, databaseQueries: [] }, 2_000_000)
    const allGroups = store.listErrors({}).groups
    for (const limit of [0, 1, 2, 5, 200, -3, Number.NaN]) {
      const groups = store.getErrorGroups(limit)
      const expected = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : 0
      expect(groups).toHaveLength(Math.min(expected, allGroups.length))
      expect(groups.map((g) => g.fingerprint)).toEqual(
        allGroups.slice(0, expected).map((g) => g.fingerprint),
      )
    }
  })
})

/* ------------------------------------------------------------------ */
/* Rebuild equivalence: incremental store vs restored-from-export     */
/* ------------------------------------------------------------------ */

describe('TelemetryStore rebuild equivalence (property)', () => {
  it('restored stores answer reads identically to incremental stores', () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      const rng = mulberry32(seed * 529)
      const now = 5_000_000
      const source = new TelemetryStore({ now: () => now })
      const traceIds: string[] = []
      for (let trace = 0; trace < 22; trace += 1) {
        const traceId = pad(trace + 1, 32)
        traceIds.push(traceId)
        const start = 1_000_000 + trace * 10_000
        const spans: StackNextSpanInput[] = [
          {
            ...randomSpan(rng, traceId, 0, start),
            startTime: start,
            endTime: start + 900,
            durationMs: 900,
            route: pick(rng, ROUTES),
          },
          {
            ...randomSpan(rng, traceId, 1, start),
            startTime: start + 10,
            endTime: start + 20,
            durationMs: 10,
          },
        ]
        const errors: StackNextErrorInput[] = chance(rng, 0.5)
          ? [
              {
                id: `rb-${seed}-${trace}`,
                message: 'rebuild boom',
                name: 'Error',
                timestamp: start + 4_000,
                route: spans[0]!.route,
                attributes: {},
              },
            ]
          : []
        source.ingest({ version: 1, instance: INSTANCE, spans, errors, databaseQueries: [] }, now)
      }

      const restored = new TelemetryStore({ now: () => now })
      restored.restore(source.exportAll())

      expect(restored.summary(), `seed=${seed}`).toEqual(source.summary())
      expect(restored.listTraces({ limit: 200 }).items.map((t) => t.traceId)).toEqual(
        source.listTraces({ limit: 200 }).items.map((t) => t.traceId),
      )
      expect(
        restored.listErrors({ limit: 200 }).items.map((e) => [e.id, e.resolvedTraceId]),
      ).toEqual(source.listErrors({ limit: 200 }).items.map((e) => [e.id, e.resolvedTraceId]))
      for (const traceId of traceIds) {
        const a = source.getTrace(traceId)!
        const b = restored.getTrace(traceId)!
        expect(b.spans.map((s) => s.spanId)).toEqual(a.spans.map((s) => s.spanId))
        expect(b.errors.map((e) => e.id)).toEqual(a.errors.map((e) => e.id))
        expect(b.missingParentSpanIds).toEqual(a.missingParentSpanIds)
      }
      const snapA = source.getDiagnosticSnapshot()
      const snapB = restored.getDiagnosticSnapshot()
      expect(snapB.spans.map((s) => s.spanId)).toEqual(snapA.spans.map((s) => s.spanId))
      expect(snapB.firstEventTime).toBe(snapA.firstEventTime)
      expect(snapB.lastEventTime).toBe(snapA.lastEventTime)
    }
  })
})

/* ------------------------------------------------------------------ */
/* Error correlation vs brute-force oracle                            */
/* ------------------------------------------------------------------ */

describe('TelemetryStore error correlation oracle (property)', () => {
  it('matches the brute-force linear scan including ties and span routes', () => {
    for (let seed = 1; seed <= 16; seed += 1) {
      const rng = mulberry32(seed * 2718)
      const now = 9_000_000
      const store = new TelemetryStore({ maxSpans: 5_000, now: () => now })
      const base = 1_000_000
      const traceOrder: string[] = []
      const errorsById = new Map<string, StackNextErrorInput>()

      for (let trace = 0; trace < 14; trace += 1) {
        const traceId = pad(trace + 1, 32)
        traceOrder.push(traceId)
        const start = base + int(rng, 0, 5) * 1_000
        const method = pick(rng, METHODS)
        const route = pick(rng, ROUTES)
        const root: StackNextSpanInput = {
          ...randomSpan(rng, traceId, 0, start),
          startTime: start,
          endTime: start + 100,
          durationMs: 100,
          method,
          route,
          name: `${method} ${route}`,
        }
        const childRoutes: StackNextSpanInput[] = []
        if (chance(rng, 0.6)) {
          childRoutes.push({
            ...randomSpan(rng, traceId, 1, start),
            startTime: start + 1,
            endTime: start + 2,
            durationMs: 1,
            route: pick(rng, [...ROUTES, '/child-only']),
          })
        }
        const traceErrors: StackNextErrorInput[] = []
        for (let e = 0; e < 3; e += 1) {
          const error: StackNextErrorInput = {
            id: `corr-${seed}-${trace}-${e}`,
            message: 'correlated boom',
            name: 'Error',
            timestamp: base + int(rng, 0, 6) * 1_000 + pick(rng, [0, 500]),
            ...(chance(rng, 0.7) ? { method: pick(rng, METHODS) } : {}),
            ...(chance(rng, 0.8) ? { route: pick(rng, [...ROUTES, '/child-only']) } : {}),
            ...(chance(rng, 0.5) ? { requestPath: pick(rng, [...ROUTES, '/child-only']) } : {}),
            attributes: {},
          }
          traceErrors.push(error)
          errorsById.set(error.id, error)
        }
        store.ingest(
          {
            version: 1,
            instance: INSTANCE,
            spans: [root, ...childRoutes],
            errors: traceErrors,
            databaseQueries: [],
          },
          now,
        )
      }

      // Brute-force oracle: the original linear scan, verbatim semantics.
      const oracle = (error: StackNextErrorInput): string | null => {
        const target = error.requestPath ?? error.route
        if (!target) return null
        let best: { traceId: string; distance: number } | null = null
        for (const traceId of traceOrder) {
          const trace = store.getTrace(traceId)!
          const request = trace.request!
          const routeMatches =
            request.route === target ||
            request.route === error.route ||
            trace.spans.some((span) => span.route === target)
          if (!routeMatches) continue
          if (error.method && request.method !== error.method) continue
          const distance = Math.abs(request.timestamp - error.timestamp)
          if (distance > 30_000) continue
          if (!best || distance < best.distance) best = { traceId: request.traceId, distance }
        }
        return best?.traceId ?? null
      }

      const listed = store.listErrors({ limit: 200 }).items
      expect(listed.length).toBe(errorsById.size)
      for (const item of listed) {
        const error = errorsById.get(item.id)!
        expect(item.resolvedTraceId, `seed=${seed} id=${item.id}`).toBe(oracle(error))
      }
    }
  })

  it('honours the correlation window boundary exactly', () => {
    const store = new TelemetryStore({ now: () => 9_000_000 })
    const traceId = pad(1, 32)
    store.ingest(
      {
        version: 1,
        instance: INSTANCE,
        spans: [
          {
            ...randomSpan(mulberry32(3), traceId, 0, 1_000_000),
            startTime: 1_000_000,
            endTime: 1_000_100,
            durationMs: 100,
            route: '/edge',
            method: 'GET',
            name: 'GET /edge',
          },
        ],
        errors: [
          { id: 'at-edge', message: 'x', name: 'Error', timestamp: 1_030_000, route: '/edge', attributes: {} },
          { id: 'past-edge', message: 'x', name: 'Error', timestamp: 1_030_001, route: '/edge', attributes: {} },
          { id: 'before-edge', message: 'x', name: 'Error', timestamp: 970_000, route: '/edge', attributes: {} },
        ],
        databaseQueries: [],
      },
      9_000_000,
    )
    const resolved = new Map(store.listErrors({}).items.map((e) => [e.id, e.resolvedTraceId]))
    expect(resolved.get('at-edge')).toBe(traceId)
    expect(resolved.get('past-edge')).toBeNull()
    expect(resolved.get('before-edge')).toBe(traceId)
  })
})
