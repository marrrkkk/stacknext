#!/usr/bin/env node
/**
 * Exhaustive small-state verification for TelemetryStore semantics.
 *
 * BFS-explores every reachable state of an independent spec model of the
 * store contract (ingest with replace/dedup, retention prune with pin
 * protection, capacity eviction, pin registry, revision accounting) over
 * a small action alphabet, asserts the invariants on EVERY transition:
 *
 *   - boundedness: spans <= maxSpans, errors/queries <= derived caps,
 *     pinned <= scaled cap;
 *   - accounting identity per kind:
 *       received == stored + capacityDrops + retentionDrops
 *                    (+ duplicate suppressions / span replacements);
 *   - pin integrity: every pinned trace still has >= 1 record;
 *   - revision: changes exactly when the modeled store would advance it.
 *
 * Every visited state's representative action sequence is then replayed
 * against the real TelemetryStore and the observable state (counts,
 * stats, pinned list, revision, per-trace presence) must match the model.
 *
 * Scope limits (documented in docs/architecture/invariants.md): the
 * derived error/query caps have a floor of 100 in the real store, so
 * exhaustive exploration exercises span capacity (maxSpans=4) fully but
 * error/query capacity only through dedup/prune; pin cap is scaled to
 * the 2-trace pool (real cap 50 is covered by the seeded property suite
 * in packages/core/test/store-properties.test.ts). Record ages are
 * bucketed fresh/expired, which is exact for this alphabet because the
 * clock advance (1500ms) exceeds the retention window (1000ms).
 *
 * Run: node scripts/verify-store-model.mjs
 */
import { TelemetryStore } from '../packages/core/dist/index.js'

const MAX_SPANS = 4
const RETENTION_MS = 1_000
const ADVANCE_MS = 1_500
const PIN_CAP = 2
const MAX_DEPTH = 40
const TRACE_A = 'a'.repeat(32)
const TRACE_B = 'b'.repeat(32)
const INSTANCE = {
  instanceId: 'model-check',
  serviceName: 'model-check',
  projectName: 'model-check',
  sdkVersion: '0',
  runtime: 'nodejs',
}

const derivedCap = (total, divisor, cap) =>
  Math.max(100, Math.min(cap, Math.floor(total / divisor)))
const CAPS = {
  spans: MAX_SPANS,
  errors: derivedCap(MAX_SPANS, 5, 1_000),
  queries: derivedCap(MAX_SPANS, 2, 2_000),
}

function freshState() {
  return {
    clock: 0,
    spans: [], // {key, traceId, receivedAt} oldest-first
    errors: [], // {id, traceId|null, receivedAt}
    queries: [],
    pinned: [], // newest-first
    revision: 0,
    counters: {
      spansReceived: 0,
      errorsReceived: 0,
      queriesReceived: 0,
      spanReplacements: 0,
      dupErrors: 0,
      dupQueries: 0,
      capacity: { spans: 0, errors: 0, queries: 0 },
      retention: { spans: 0, errors: 0, queries: 0 },
      pinnedDrops: 0,
    },
  }
}

function hasTrace(state, traceId) {
  return (
    state.spans.some((r) => r.traceId === traceId) ||
    state.errors.some((r) => r.traceId === traceId) ||
    state.queries.some((r) => r.traceId === traceId)
  )
}

function unpinIfEmpty(state, traceId) {
  if (traceId && !hasTrace(state, traceId)) {
    state.pinned = state.pinned.filter((id) => id !== traceId)
  }
}

function prune(state, now) {
  const cutoff = now - RETENTION_MS
  let removed = 0
  const trim = (list, kind) => {
    let index = 0
    while (index < list.length) {
      const record = list[index]
      if (record.traceId && state.pinned.includes(record.traceId)) {
        index += 1
        continue
      }
      if (record.receivedAt > cutoff) break
      list.splice(index, 1)
      state.counters.retention[kind] += 1
      removed += 1
      unpinIfEmpty(state, record.traceId)
    }
  }
  trim(state.spans, 'spans')
  trim(state.errors, 'errors')
  trim(state.queries, 'queries')
  if (removed > 0) state.revision += 1
  return removed
}

function capacity(state, list, kind, maximum) {
  let removed = 0
  while (list.length > maximum) {
    let index = list.findIndex(
      (r) => !r.traceId || !state.pinned.includes(r.traceId),
    )
    if (index < 0) index = 0
    const [record] = list.splice(index, 1)
    state.counters.capacity[kind] += 1
    removed += 1
    unpinIfEmpty(state, record.traceId)
  }
  return removed
}

function applyAction(state, action) {
  const at = state.clock
  switch (action.type) {
    case 'span': {
      const removed = prune(state, at)
      const key = `${action.trace}:${action.slot}`
      const existing = state.spans.findIndex((r) => r.key === key)
      if (existing >= 0) {
        state.spans.splice(existing, 1)
        state.counters.spanReplacements += 1
      }
      state.spans.push({ key, traceId: action.trace, receivedAt: at })
      state.counters.spansReceived += 1
      const capRemoved = capacity(state, state.spans, 'spans', CAPS.spans)
      if (removed > 0 || capRemoved > 0 || true) state.revision += 1
      break
    }
    case 'error': {
      const removed = prune(state, at)
      if (state.errors.some((r) => r.id === action.id)) {
        state.counters.dupErrors += 1
      } else {
        state.errors.push({ id: action.id, traceId: action.traceId, receivedAt: at })
      }
      state.counters.errorsReceived += 1
      const capRemoved = capacity(state, state.errors, 'errors', CAPS.errors)
      if (removed > 0 || capRemoved > 0 || true) state.revision += 1
      break
    }
    case 'query': {
      const removed = prune(state, at)
      if (state.queries.some((r) => r.id === action.id)) {
        state.counters.dupQueries += 1
      } else {
        state.queries.push({ id: action.id, traceId: action.traceId, receivedAt: at })
      }
      state.counters.queriesReceived += 1
      const capRemoved = capacity(state, state.queries, 'queries', CAPS.queries)
      if (removed > 0 || capRemoved > 0 || true) state.revision += 1
      break
    }
    case 'advance': {
      state.clock += ADVANCE_MS
      prune(state, state.clock)
      break
    }
    case 'pin': {
      if (!/^[0-9a-f]{32}$/i.test(action.trace) || !hasTrace(state, action.trace)) break
      state.pinned = [action.trace, ...state.pinned.filter((id) => id !== action.trace)]
      while (state.pinned.length > PIN_CAP) {
        state.pinned.pop()
        state.counters.pinnedDrops += 1
      }
      prune(state, at)
      state.revision += 1
      break
    }
    case 'unpin': {
      const index = state.pinned.indexOf(action.trace)
      if (index < 0) break
      state.pinned.splice(index, 1)
      state.revision += 1
      break
    }
  }
}

function checkInvariants(state, label) {
  const c = state.counters
  const fail = (msg) => {
    throw new Error(`invariant violated (${label}): ${msg}`)
  }
  if (state.spans.length > CAPS.spans) fail('span bound')
  if (state.errors.length > CAPS.errors) fail('error bound')
  if (state.queries.length > CAPS.queries) fail('query bound')
  if (state.pinned.length > PIN_CAP) fail('pin bound')
  for (const pinned of state.pinned) {
    if (!hasTrace(state, pinned)) fail(`pinned trace ${pinned} has no records`)
  }
  const spanIdentity =
    c.spansReceived ===
    state.spans.length +
      c.capacity.spans +
      c.retention.spans +
      c.spanReplacements
  const errorIdentity =
    c.errorsReceived ===
    state.errors.length + c.capacity.errors + c.retention.errors + c.dupErrors
  const queryIdentity =
    c.queriesReceived ===
    state.queries.length + c.capacity.queries + c.retention.queries + c.dupQueries
  if (!spanIdentity) fail('span accounting identity')
  if (!errorIdentity) fail('error accounting identity')
  if (!queryIdentity) fail('query accounting identity')
}

function canonicalKey(state) {
  const age = (receivedAt) => (receivedAt <= state.clock - RETENTION_MS ? 'x' : 'f')
  return JSON.stringify({
    spans: state.spans.map((r) => [r.key, age(r.receivedAt)]),
    errors: state.errors.map((r) => [r.id, r.traceId, age(r.receivedAt)]),
    queries: state.queries.map((r) => [r.id, r.traceId, age(r.receivedAt)]),
    pinned: state.pinned,
  })
}

const ACTIONS = [
  { type: 'span', trace: TRACE_A, slot: 1 },
  { type: 'span', trace: TRACE_A, slot: 2 },
  { type: 'span', trace: TRACE_B, slot: 1 },
  { type: 'error', id: 'e1', traceId: TRACE_A },
  { type: 'error', id: 'e2', traceId: null },
  { type: 'query', id: 'q1', traceId: TRACE_B },
  { type: 'advance' },
  { type: 'pin', trace: TRACE_A },
  { type: 'pin', trace: TRACE_B },
  { type: 'unpin', trace: TRACE_A },
]

function applyToReal(store, action, clock) {
  const now = clock.now
  const spanOf = (action) => ({
    traceId: action.trace,
    spanId: String(action.slot).padStart(16, '0'),
    name: 'GET /x',
    kind: 'server',
    startTime: now,
    endTime: now + 1,
    durationMs: 1,
    status: 'unset',
    serviceName: 'model-check',
    attributes: {},
    events: [],
    resource: {},
  })
  switch (action.type) {
    case 'span':
      store.ingest(
        { version: 1, instance: INSTANCE, spans: [spanOf(action)], errors: [], databaseQueries: [] },
        now,
      )
      break
    case 'error':
      store.ingest(
        {
          version: 1,
          instance: INSTANCE,
          spans: [],
          errors: [
            {
              id: action.id,
              message: 'boom',
              name: 'Error',
              timestamp: now,
              ...(action.traceId ? { traceId: action.traceId } : {}),
              attributes: {},
            },
          ],
          databaseQueries: [],
        },
        now,
      )
      break
    case 'query':
      store.ingest(
        {
          version: 1,
          instance: INSTANCE,
          spans: [],
          errors: [],
          databaseQueries: [
            {
              id: action.id,
              traceId: action.traceId,
              timestamp: now,
              durationMs: 1,
              sql: 'select 1',
              databaseSystem: 'sqlite',
              operation: 'SELECT',
              success: true,
              source: 'drizzle',
              attributes: {},
            },
          ],
        },
        now,
      )
      break
    case 'advance':
      clock.now += ADVANCE_MS
      store.prune(clock.now)
      break
    case 'pin':
      store.pin(action.trace, now)
      break
    case 'unpin':
      store.unpin(action.trace)
      break
  }
}

function replay(actions) {
  const clock = { now: 0 }
  const store = new TelemetryStore({
    maxSpans: MAX_SPANS,
    retentionMs: RETENTION_MS,
    now: () => clock.now,
  })
  for (const action of actions) applyToReal(store, action, clock)
  return store
}

function compareCounts(model, store) {
  const stats = store.getStats()
  const c = model.counters
  const problems = []
  if (store.spanCount !== model.spans.length) problems.push(`spans ${store.spanCount}!=${model.spans.length}`)
  if (store.errorCount !== model.errors.length) problems.push(`errors ${store.errorCount}!=${model.errors.length}`)
  if (store.databaseQueryCount !== model.queries.length) {
    problems.push(`queries ${store.databaseQueryCount}!=${model.queries.length}`)
  }
  if (stats.spansReceived !== c.spansReceived) problems.push('spansReceived')
  if (stats.errorsReceived !== c.errorsReceived) problems.push('errorsReceived')
  if (stats.databaseQueriesReceived !== c.queriesReceived) problems.push('queriesReceived')
  const droppedCap = c.capacity.spans + c.capacity.errors + c.capacity.queries
  const droppedRet = c.retention.spans + c.retention.errors + c.retention.queries
  if (stats.dropped.capacity !== droppedCap) problems.push(`dropped.capacity ${stats.dropped.capacity}!=${droppedCap}`)
  if (stats.dropped.retention !== droppedRet) problems.push(`dropped.retention ${stats.dropped.retention}!=${droppedRet}`)
  if (stats.pinnedDrops !== c.pinnedDrops) problems.push('pinnedDrops')
  if (store.storeRevision !== model.revision) {
    problems.push(`revision ${store.storeRevision}!=${model.revision}`)
  }
  if (JSON.stringify(store.pinnedTraceIds) !== JSON.stringify(model.pinned)) {
    problems.push('pinned list')
  }
  return problems
}

function compareReal(model, actions) {
  const store = replay(actions)
  const problems = compareCounts(model, store)
  // getTrace prunes on read in the real store; compare presence after a
  // virtual prune of the model clone (counters/revision already compared).
  const prunedModel = structuredClone(model)
  prune(prunedModel, prunedModel.clock)
  for (const traceId of [TRACE_A, TRACE_B]) {
    const present = prunedModel.spans.some((r) => r.traceId === traceId) ||
      prunedModel.errors.some((r) => r.traceId === traceId) ||
      prunedModel.queries.some((r) => r.traceId === traceId)
    const realPresent = store.getTrace(traceId) !== null
    if (present !== realPresent) problems.push(`presence ${traceId.slice(0, 4)}`)
  }
  return problems
}

function main() {
  const started = performance.now()
  const initial = freshState()
  checkInvariants(initial, 'initial')
  const visited = new Map()
  visited.set(canonicalKey(initial), { state: initial, actions: [] })
  const queue = [{ state: initial, actions: [], depth: 0 }]
  let transitions = 0
  let replayed = 0
  const replayFailures = []

  while (queue.length > 0) {
    const { state, actions, depth } = queue.shift()
    if (depth >= MAX_DEPTH) continue
    for (const action of ACTIONS) {
      const next = structuredClone(state)
      applyAction(next, action)
      transitions += 1
      checkInvariants(next, `after ${JSON.stringify(action)} at depth ${depth}`)
      const key = canonicalKey(next)
      if (!visited.has(key)) {
        const nextActions = [...actions, action]
        visited.set(key, { state: next, actions: nextActions })
        queue.push({ state: next, actions: nextActions, depth: depth + 1 })
        const problems = compareReal(next, nextActions)
        replayed += 1
        if (problems.length > 0) {
          replayFailures.push({ actions: nextActions, problems })
          if (replayFailures.length >= 5) {
            console.error('FAIL: model/real divergences (first 5):')
            for (const f of replayFailures) console.error(JSON.stringify(f.actions), f.problems.join(', '))
            process.exitCode = 1
            return
          }
        }
      }
    }
  }

  // Phase 2: production-cap saturation walks. The BFS above explores the
  // scaled state space exhaustively; these deterministic + seeded walks
  // cross the REAL derived error/query caps (100 at maxSpans=4) with
  // unique ids, pins, and advances, comparing model vs real store after
  // every single operation.
  let saturationSteps = 0
  const saturationFailures = []
  const runWalk = (label, actions) => {
    const model = freshState()
    const clock = { now: 0 }
    const store = new TelemetryStore({
      maxSpans: MAX_SPANS,
      retentionMs: RETENTION_MS,
      now: () => clock.now,
    })
    for (const action of actions) {
      applyAction(model, action)
      applyToReal(store, action, clock)
      saturationSteps += 1
      checkInvariants(model, `${label}: ${JSON.stringify(action)}`)
      const problems = compareCounts(model, store)
      if (problems.length > 0) {
        saturationFailures.push({ label, action, problems })
        if (saturationFailures.length >= 5) break
      }
    }
  }
  const errorSaturation = [
    { type: 'error', id: 'e0', traceId: TRACE_A },
    { type: 'pin', trace: TRACE_A },
  ]
  for (let i = 1; i <= 104; i += 1) {
    errorSaturation.push({
      type: 'error',
      id: `e${i}`,
      traceId: i % 3 === 0 ? TRACE_A : i % 3 === 1 ? null : TRACE_B,
    })
  }
  errorSaturation.push(
    { type: 'advance' },
    { type: 'unpin', trace: TRACE_A },
    { type: 'advance' },
    { type: 'error', id: 'e0', traceId: TRACE_A },
    { type: 'error', id: 'e200', traceId: TRACE_B },
  )
  runWalk('error-cap saturation', errorSaturation)
  const querySaturation = [{ type: 'query', id: 'q0', traceId: TRACE_B }]
  for (let i = 1; i <= 104; i += 1) {
    querySaturation.push({
      type: 'query',
      id: `q${i}`,
      traceId: i % 2 === 0 ? TRACE_B : TRACE_A,
    })
    if (i === 50) querySaturation.push({ type: 'pin', trace: TRACE_B })
  }
  querySaturation.push({ type: 'advance' }, { type: 'unpin', trace: TRACE_B }, { type: 'advance' })
  runWalk('query-cap saturation', querySaturation)

  const mulberry32 = (seed) => {
    let s = seed >>> 0
    return () => {
      s = (s + 0x6d2b79f5) >>> 0
      let v = s
      v = Math.imul(v ^ (v >>> 15), v | 1)
      v ^= v + Math.imul(v ^ (v >>> 7), v | 61)
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296
    }
  }
  for (let seed = 1; seed <= 3; seed += 1) {
    const rng = mulberry32(seed * 1009)
    const actions = []
    let errorId = 0
    let queryId = 0
    for (let i = 0; i < 400; i += 1) {
      const roll = rng()
      if (roll < 0.3) {
        actions.push({ type: 'error', id: `w${seed}-e${errorId++}`, traceId: rng() < 0.5 ? TRACE_A : null })
      } else if (roll < 0.5) {
        actions.push({ type: 'query', id: `w${seed}-q${queryId++}`, traceId: rng() < 0.5 ? TRACE_B : TRACE_A })
      } else if (roll < 0.65) {
        actions.push({
          type: 'span',
          trace: rng() < 0.5 ? TRACE_A : TRACE_B,
          slot: 1 + Math.floor(rng() * 2),
        })
      } else if (roll < 0.75) {
        actions.push({ type: 'advance' })
      } else if (roll < 0.88) {
        actions.push({ type: 'pin', trace: rng() < 0.5 ? TRACE_A : TRACE_B })
      } else {
        actions.push({ type: 'unpin', trace: rng() < 0.5 ? TRACE_A : TRACE_B })
      }
    }
    runWalk(`seeded walk seed=${seed}`, actions)
  }

  const elapsed = ((performance.now() - started) / 1000).toFixed(1)
  console.log(`states explored: ${visited.size}`)
  console.log(`transitions checked: ${transitions}`)
  console.log(`sequences replayed against real TelemetryStore: ${replayed}`)
  console.log(`saturation/walk steps compared: ${saturationSteps}`)
  console.log(`elapsed: ${elapsed}s`)
  if (replayFailures.length > 0 || saturationFailures.length > 0) {
    console.error('FAIL: divergences:', [...replayFailures, ...saturationFailures].slice(0, 5))
    process.exitCode = 1
    return
  }
  console.log('PASS: boundedness, accounting identities, pin integrity, and revision semantics hold on every explored transition; model and real store agree on every visited state and every saturation/walk step.')
}

main()
