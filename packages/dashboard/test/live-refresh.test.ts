import { describe, expect, it } from 'vitest'
import { isLiveListPath, isLiveRowTarget } from '../src/app/live-refresh'

/**
 * Pure-function properties for the live-refresh gating helpers
 * (historical fix 7968526: hold live refreshes while a row is hovered,
 * plus the 60b9c10 list-page flush widening).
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

describe('isLiveListPath (property)', () => {
  it('is true exactly when the last path segment is traces or database', () => {
    const segments = ['', 'traces', 'database', 'errors', 'x', 'snapshot', 'traces-bank']
    for (let seed = 1; seed <= 20; seed += 1) {
      const rng = mulberry32(seed * 13)
      for (let i = 0; i < 40; i += 1) {
        const parts = Array.from(
          { length: 1 + Math.floor(rng() * 3) },
          () => segments[Math.floor(rng() * segments.length)],
        )
        const suffix = rng() < 0.4 ? '?view=requests' : rng() < 0.3 ? '#frag' : ''
        const path = `${parts.join('/')}${suffix}`
        const pathname = path.split(/[?#]/)[0]!
        const last = pathname.split('/').pop() ?? ''
        const expected = last === 'traces' || last === 'database'
        expect(isLiveListPath(path), path).toBe(expected)
      }
    }
    expect(isLiveListPath('/traces')).toBe(true)
    expect(isLiveListPath('/database?x=1')).toBe(true)
    expect(isLiveListPath('/traces/')).toBe(false)
    expect(isLiveListPath('traces')).toBe(true)
    expect(isLiveListPath('/overview')).toBe(false)
  })
})

describe('isLiveRowTarget (property)', () => {
  it('requires an Element matching a live row selector', () => {
    class FakeElement {
      constructor(private readonly match: boolean) {}
      closest(selector: string): unknown {
        expect(selector).toContain('.table tbody tr')
        expect(selector).toContain('.list-row')
        return this.match ? this : null
      }
    }
    const g = globalThis as { Element?: unknown }
    const previous = g.Element
    g.Element = FakeElement
    try {
      const rng = mulberry32(7)
      for (let i = 0; i < 40; i += 1) {
        const roll = rng()
        if (roll < 0.2) {
          expect(isLiveRowTarget(null)).toBe(false)
        } else if (roll < 0.4) {
          expect(isLiveRowTarget({} as EventTarget)).toBe(false)
        } else {
          const match = rng() < 0.5
          expect(isLiveRowTarget(new FakeElement(match) as unknown as EventTarget)).toBe(match)
        }
      }
    } finally {
      if (previous === undefined) delete g.Element
      else g.Element = previous
    }
  })
})
