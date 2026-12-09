import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { SnapshotCache, type SnapshotCacheEntry } from '../src/collector/snapshot-cache.js'
import { SessionStore } from '../src/collector/session.js'

/**
 * Cache-accounting properties for the extracted collector caches
 * (historical fix 33b4a66 bounded cache accounting; the extracted
 * classes make the bounds directly testable). SnapshotCache is checked
 * against a shadow model of its documented LRU + byte-budget contract;
 * SessionStore against the session lifecycle (issue/reuse/expire/evict).
 */

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const int = (rng: () => number, min: number, max: number) =>
  min + Math.floor(rng() * (max - min + 1))

afterEach(() => {
  vi.useRealTimers()
})

describe('SnapshotCache accounting (property)', () => {
  it('matches the LRU+budget shadow model under random put/get/drop walks', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const rng = mulberry32(seed * 911)
      const budget = [0, 100, 1_000, 32 * 1024 * 1024][int(rng, 0, 3)]!
      const cache = new SnapshotCache(budget)
      // Shadow model mirroring the documented contract.
      const model = new Map<string, { entry: SnapshotCacheEntry }>()
      let modelBytes = 0
      const modelDrop = (id: string) => {
        const existing = model.get(id)
        if (!existing) return
        model.delete(id)
        modelBytes = Math.max(0, modelBytes - existing.entry.cacheBytes)
      }
      const modelTrim = () => {
        while (model.size > 0 && (model.size > 3 || modelBytes > budget)) {
          const oldest = model.keys().next().value!
          modelDrop(oldest)
        }
      }
      const ids = ['a', 'b', 'c', 'd', 'e']
      let stamp = 0
      const check = (label: string) => {
        const stats = cache.stats()
        expect(stats.entries, `seed=${seed} ${label}`).toBe(model.size)
        expect(stats.bytes, `seed=${seed} ${label}`).toBe(modelBytes)
        expect(stats.entries).toBeLessThanOrEqual(3)
        if (budget > 0) expect(stats.bytes).toBeLessThanOrEqual(budget)
      }
      for (let step = 0; step < 150; step += 1) {
        const roll = rng()
        const id = ids[int(rng, 0, ids.length - 1)]!
        if (roll < 0.45) {
          stamp += 1
          const cacheBytes = int(rng, 0, Math.max(1, Math.floor(budget * 1.5)) + 50)
          const entry: SnapshotCacheEntry = {
            ctimeMs: stamp,
            mtimeMs: stamp,
            bytes: cacheBytes,
            cacheBytes,
            payload: undefined as never,
            store: undefined as never,
          }
          cache.put(id, entry)
          modelDrop(id)
          if (cacheBytes <= budget) {
            model.set(id, { entry })
            modelBytes += cacheBytes
            modelTrim()
          }
        } else if (roll < 0.8) {
          const known = model.get(id)?.entry
          const match = known !== undefined && rng() < 0.7
          const mtimeMs = match ? known.mtimeMs : stamp + 999
          const ctimeMs = match ? known.ctimeMs : stamp + 999
          const hit = cache.get(id, mtimeMs, ctimeMs)
          if (match && known) {
            expect(hit, `seed=${seed} step=${step}`).toBe(known)
            model.delete(id)
            model.set(id, { entry: known })
          } else {
            expect(hit, `seed=${seed} step=${step}`).toBeUndefined()
          }
        } else {
          cache.drop(id)
          modelDrop(id)
        }
        check(`step=${step}`)
      }
    }
  })

  it('never retains an entry whose estimate exceeds the budget', () => {
    const cache = new SnapshotCache(100)
    const entry = {
      ctimeMs: 1,
      mtimeMs: 1,
      bytes: 101,
      cacheBytes: 101,
      payload: undefined as never,
      store: undefined as never,
    }
    cache.put('big', entry)
    expect(cache.stats()).toEqual({ entries: 0, bytes: 0 })
    expect(cache.get('big', 1, 1)).toBeUndefined()
  })
})

describe('SessionStore lifecycle (property)', () => {
  const TTL_MS = 24 * 60 * 60 * 1_000

  function fakeExchange(cookie?: string) {
    const request = {
      headers: cookie ? { cookie } : {},
    } as unknown as IncomingMessage
    const headers = new Map<string, unknown>()
    const response = {
      setHeader: (key: string, value: unknown) => headers.set(key, value),
      getHeader: (key: string) => headers.get(key),
    } as unknown as ServerResponse
    return { request, response, headers }
  }

  it('issues, reuses, expires and evicts sessions under random walks', () => {
    vi.useFakeTimers()
    for (let seed = 1; seed <= 4; seed += 1) {
      const rng = mulberry32(seed * 389)
      let now = 1_700_000_000_000
      vi.setSystemTime(now)
      const store = new SessionStore()
      const model = new Map<string, number>()
      const issued: string[] = []

      const checkHas = (id: string, label: string) => {
        const { request } = fakeExchange(`stacknext_session=${id}`)
        const createdAt = model.get(id)
        const expected = createdAt !== undefined && now - createdAt <= TTL_MS
        expect(store.hasSession(request), `seed=${seed} ${label}`).toBe(expected)
      }

      for (let step = 0; step < 120; step += 1) {
        now += int(rng, 0, 3_600_000)
        vi.setSystemTime(now)
        const presented =
          issued.length > 0 && rng() < 0.6
            ? issued[int(rng, 0, issued.length - 1)]!
            : rng() < 0.5
              ? 'unknown-session'
              : undefined
          const { request, response, headers } = fakeExchange(
            presented ? `stacknext_session=${presented}` : undefined,
          )
        const created = model.get(presented ?? '')
        const reusable =
          presented !== undefined && created !== undefined && now - created <= TTL_MS
        const returned = store.sessionForRequest(request, response)
        if (reusable) {
          expect(returned, `seed=${seed} step=${step}`).toBe(presented)
          expect(headers.has('set-cookie')).toBe(false)
        } else {
          expect(returned, `seed=${seed} step=${step}`).not.toBe(presented)
          expect(issued).not.toContain(returned)
          expect(headers.get('set-cookie')).toContain(`stacknext_session=${returned}`)
          issued.push(returned)
          if (presented && created !== undefined && now - created > TTL_MS) {
            model.delete(presented)
          }
          model.set(returned, now)
          if (model.size > 100) {
            const oldest = [...model.entries()].sort((a, b) => a[1] - b[1])[0]!
            model.delete(oldest[0])
          }
        }
        if (issued.length > 0) checkHas(issued[int(rng, 0, issued.length - 1)]!, `step=${step}`)
        checkHas('definitely-unknown', `step=${step}`)
      }
    }
  })
})
