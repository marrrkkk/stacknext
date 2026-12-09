import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * Fake-timer property harness for the dashboard live-refresh state machines
 * (historical fixes 96233ad / 60b9c10: coalesced flushes, single-flight
 * loads, hidden-tab pauses). Uses the same minimal React-slot host as
 * hooks.test.ts. useLiveTelemetry is checked against a shadow model of the
 * documented flush semantics after every generated operation; useAsync is
 * checked against single-flight / stale-settle invariants.
 */

// A minimal hook host lets these tests control pending promises and effect
// ticks without a DOM renderer. State/ref slots survive renders, as in React.
const host = vi.hoisted(() => ({
  slots: [] as unknown[],
  cursor: 0,
  effects: [] as Array<() => void>,
  cleanups: [] as Array<() => void>,
}))
vi.mock('react', () => ({
  useRef: (value: unknown) => {
    const index = host.cursor++
    return host.slots[index] ??= { current: value }
  },
  useState: (value: unknown) => {
    const index = host.cursor++
    if (!(index in host.slots)) host.slots[index] = value
    return [host.slots[index], (next: unknown) => {
      host.slots[index] = typeof next === 'function' ? next(host.slots[index]) : next
    }]
  },
  useCallback: (callback: unknown) => callback,
  useEffect: (effect: () => void | (() => void), deps: unknown[]) => {
    const index = host.cursor++
    const previous = host.slots[index] as unknown[] | undefined
    if (previous && deps.every((dep, i) => Object.is(dep, previous[i]))) return
    host.slots[index] = deps
    host.effects.push(() => {
      host.cleanups[index]?.()
      const cleanup = effect()
      host.cleanups[index] = cleanup ?? (() => {})
    })
  },
}))
import { useAsync, useLiveTelemetry } from '../src/hooks'

function render<T>(hook: () => T): T {
  host.cursor = 0
  const result = hook()
  host.effects.splice(0).forEach((effect) => effect())
  return result
}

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

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

interface DocStub {
  hidden: boolean
  listeners: Map<string, () => void>
  addEventListener: (name: string, cb: () => void) => void
  removeEventListener: (name: string) => void
}

function stubDocument(): DocStub {
  const doc: DocStub = {
    hidden: false,
    listeners: new Map(),
    addEventListener(name, cb) {
      doc.listeners.set(name, cb)
    },
    removeEventListener() {},
  }
  vi.stubGlobal('document', doc)
  return doc
}

function resetHost(): void {
  host.cleanups.forEach((cleanup) => cleanup?.())
  host.slots = []
  host.cleanups = []
  host.effects = []
}

afterEach(() => {
  resetHost()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/* ------------------------------------------------------------------ */
/* useLiveTelemetry shadow model                                       */
/* ------------------------------------------------------------------ */

interface LiveModelState {
  status: 'connecting' | 'live' | 'reconnecting'
  sequence: number
  lastEventAt: number | null
  spanEpoch: number
  errorEpoch: number
  queryEpoch: number
  telemetryEpoch: number
}

class LiveModel {
  state: LiveModelState = {
    status: 'connecting',
    sequence: 0,
    lastEventAt: null,
    spanEpoch: 0,
    errorEpoch: 0,
    queryEpoch: 0,
    telemetryEpoch: 0,
  }
  private pending: {
    sequence: number
    lastEventAt: number
    spans: boolean
    errors: boolean
    queries: boolean
  } | null = null
  private timerAt: number | null = null
  private lastSequence = 0
  private streamStatus: LiveModelState['status'] = 'connecting'

  constructor(
    private readonly flushMs: () => number,
    private readonly hidden: () => boolean,
    private readonly now: () => number,
  ) {}

  private setStatus(next: LiveModelState['status']): void {
    if (this.streamStatus === next) return
    this.streamStatus = next
    this.state.status = next
  }

  open(): void {
    this.setStatus('live')
  }

  error(): void {
    if (this.streamStatus === 'connecting') return
    this.setStatus('reconnecting')
  }

  private flush(): void {
    this.timerAt = null
    if (!this.pending || this.hidden()) return
    const pending = this.pending
    this.pending = null
    this.lastSequence = Math.max(this.lastSequence, pending.sequence)
    this.state.sequence = this.lastSequence
    this.state.lastEventAt = pending.lastEventAt
    this.state.spanEpoch += pending.spans ? 1 : 0
    this.state.errorEpoch += pending.errors ? 1 : 0
    this.state.queryEpoch += pending.queries ? 1 : 0
    this.state.telemetryEpoch += 1
  }

  private schedule(): void {
    if (this.hidden() || this.timerAt !== null) return
    this.timerAt = this.now() + this.flushMs()
  }

  telemetry(payload: {
    sequence?: number
    accepted?: { spans?: number; errors?: number; databaseQueries?: number }
  }): void {
    this.setStatus('live')
    const accepted = payload.accepted
    const unknown = accepted === undefined
    const spans = unknown || (accepted.spans ?? 0) > 0
    const errors = unknown || (accepted.errors ?? 0) > 0
    const queries = unknown || (accepted.databaseQueries ?? 0) > 0
    const sequence = payload.sequence ?? (this.pending?.sequence ?? this.lastSequence) + 1
    const now = this.now()
    if (this.pending) {
      this.pending.sequence = Math.max(this.pending.sequence, sequence)
      this.pending.lastEventAt = now
      this.pending.spans = this.pending.spans || spans
      this.pending.errors = this.pending.errors || errors
      this.pending.queries = this.pending.queries || queries
    } else {
      this.pending = { sequence, lastEventAt: now, spans, errors, queries }
    }
    this.schedule()
  }

  becameVisible(): void {
    if (this.hidden() || !this.pending) return
    this.flush()
  }

  advanceTo(now: number): void {
    if (this.timerAt !== null && this.timerAt <= now) this.flush()
  }
}

describe('useLiveTelemetry coalescing (property)', () => {
  it('matches the shadow flush model under random event/timer/visibility walks', () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      resetHost()
      const rng = mulberry32(seed * 1013)
      vi.useFakeTimers()
      vi.stubGlobal('window', globalThis)
      const doc = stubDocument()
      const listeners = new Map<string, (event: { data: string }) => void>()
      vi.stubGlobal('EventSource', class {
        addEventListener(name: string, callback: (event: { data: string }) => void) {
          listeners.set(name, callback)
        }
        removeEventListener() {}
        close() {}
      })
      let flushMs = 1_000
      const model = new LiveModel(
        () => flushMs,
        () => doc.hidden,
        () => Date.now(),
      )
      render(() => useLiveTelemetry(flushMs))
      const emit = (name: string, data = '') => {
        listeners.get(name)?.({ data })
      }
      const check = (label: string) => {
        const actual = render(() => useLiveTelemetry(flushMs))
        expect(actual, `seed=${seed} ${label}`).toEqual(model.state)
      }
      check('initial')

      for (let step = 0; step < 120; step += 1) {
        const roll = rng()
        if (roll < 0.45) {
          const withSequence = rng() < 0.6
          const payload: { sequence?: number; accepted?: { spans?: number; errors?: number; databaseQueries?: number } } = {}
          if (withSequence) payload.sequence = 1 + Math.floor(rng() * 500)
          if (rng() < 0.75) {
            payload.accepted = {
              spans: Math.floor(rng() * 3),
              errors: Math.floor(rng() * 2),
              databaseQueries: Math.floor(rng() * 2),
            }
          }
          model.telemetry(payload)
          emit('telemetry', JSON.stringify(payload))
        } else if (roll < 0.55) {
          model.open()
          emit(rng() < 0.5 ? 'open' : 'ready')
        } else if (roll < 0.62) {
          model.error()
          emit('error')
        } else if (roll < 0.72) {
          doc.hidden = !doc.hidden
          if (!doc.hidden) model.becameVisible()
          doc.listeners.get('visibilitychange')?.()
        } else if (roll < 0.8) {
          flushMs = [250, 1_000, 2_000][Math.floor(rng() * 3)]!
          render(() => useLiveTelemetry(flushMs))
        } else {
          const delta = Math.floor(rng() * 3_000)
          vi.advanceTimersByTime(delta)
          model.advanceTo(Date.now())
        }
        check(`step=${step}`)
      }
      vi.useRealTimers()
    }
  })
})

/* ------------------------------------------------------------------ */
/* useAsync single-flight invariants                                   */
/* ------------------------------------------------------------------ */

describe('useAsync single-flight (property)', () => {
  it('never runs two unaborted requests, collapses ticks, ignores stale settles', async () => {
    for (let seed = 1; seed <= 6; seed += 1) {
      resetHost()
      const rng = mulberry32(seed * 733)
      vi.useFakeTimers()
      vi.stubGlobal('window', globalThis)
      const doc = stubDocument()
      interface Call {
        signal: AbortSignal
        resolve: (value: string) => void
        reject: (error: Error) => void
        settled: boolean
      }
      const calls: Call[] = []
      const loader = (signal: AbortSignal): Promise<string> =>
        new Promise<string>((resolve, reject) => {
          calls.push({
            signal,
            settled: false,
            resolve: (value) => resolve(value),
            reject: (error) => reject(error),
          })
        })
      let tick = 0
      const useTestAsync = () => useAsync(loader, 'same', tick, 1_000)
      let state = render(useTestAsync)
      const trace: string[] = []
      let expectedData: string | null = null
      let expectedError: string | null = null
      let pendingTick = false
      let pendingSource = 'none'
      let lastCompletedAt = 0
      let nextIntervalAt = Date.now() + 1_000

      const check = async (label: string) => {
        await settle()
        state = render(useTestAsync)
        const active = calls.filter((c) => !c.signal.aborted && !c.settled)
        expect(active.length, `seed=${seed} ${label}: single-flight`).toBeLessThanOrEqual(1)
        expect(state.data, `seed=${seed} ${label}`).toBe(expectedData)
        expect(state.error, `seed=${seed} ${label}`).toBe(expectedError)
      }
      await check('initial')

      const settleCall = async (index: number, ok: boolean) => {
        const call = calls[index]
        trace.push(`settle#${index}(${ok ? 'ok' : 'err'}) pending=${pendingTick}/${pendingSource}`)
        if (!call || call.settled) return
        call.settled = true
        const isLatest = index === calls.length - 1
        const wasAborted = call.signal.aborted
        const callsBefore = calls.length
        if (ok) call.resolve(`value-${index}`)
        else call.reject(new Error(`error-${index}`))
        await settle()
        if (isLatest && !wasAborted) {
          lastCompletedAt = Date.now()
          if (ok) {
            expectedData = `value-${index}`
            expectedError = null
          } else {
            expectedError = `error-${index}`
          }
          if (pendingTick) {
            pendingTick = false
            expect(
              calls.length,
              `seed=${seed} trailing reload (source=${pendingSource})\n${trace.join('\n')}`,
            ).toBe(callsBefore + 1)
          }
        } else {
          // Stale or aborted settle: no state change, no trailing reload,
          // unless the abort came from a manual reload that already
          // started its replacement (counted at reload time).
          expect(calls.length, `seed=${seed} stale settle`).toBe(callsBefore)
        }
      }

      for (let step = 0; step < 80; step += 1) {
        const roll = rng()
        const inFlight = calls.some((c) => !c.settled && !c.signal.aborted)
        if (roll < 0.3) {
          const outstanding = calls.map((c, i) => [c, i] as const).filter(([c]) => !c.settled)
          if (outstanding.length > 0) {
            const [call, index] = outstanding[Math.floor(rng() * outstanding.length)]!
            await settleCall(index, rng() < 0.75)
            void call
          }
        } else if (roll < 0.5) {
          tick++
          trace.push(`tick inFlight=${inFlight}`)
          render(useTestAsync)
          if (inFlight) { pendingTick = true; pendingSource = 'refreshTick' }
        } else if (roll < 0.62) {
          const before = calls.length
          trace.push(`reload inFlight=${inFlight}`)
          state.reload()
          render(useTestAsync)
          // Manual reload starts with showLoading=true, which clears error.
          expectedError = null
          pendingTick = false
          if (inFlight) {
            expect(calls.length, `seed=${seed} manual replaces`).toBe(before + 1)
          }
        } else if (roll < 0.78) {
          doc.hidden = !doc.hidden
          trace.push(`visibility hidden=${doc.hidden} inFlight=${inFlight} sinceCompleted=${Date.now() - lastCompletedAt}`)
          doc.listeners.get('visibilitychange')?.()
          // Becoming visible with a stale completion triggers the same
          // collapsed catch-up as an interval tick; a recent completion
          // suppresses it (hook guards on lastCompletedAt).
          if (!doc.hidden && inFlight && Date.now() - lastCompletedAt >= 1_000) {
            pendingTick = true
            pendingSource = 'visibility'
          }
        } else {
          const callsBefore = calls.length
          const adv = Math.floor(rng() * 2_500)
          trace.push(`advance ${adv} hidden=${doc.hidden} inFlight=${inFlight}`)
          vi.advanceTimersByTime(adv)
          await settle()
          if (doc.hidden) {
            expect(calls.length, `seed=${seed} hidden interval`).toBe(callsBefore)
          }
          // The hook's interval only collapses into pending when a tick
          // actually fires during the advance (boundaries every 1000ms
          // from first render); a sub-boundary advance sets nothing. If
          // idle, the first tick starts a request and later ticks in the
          // same advance collapse into pending.
          let fired = 0
          while (nextIntervalAt <= Date.now()) {
            fired++
            nextIntervalAt += 1_000
          }
          if (fired > 0 && !doc.hidden) {
            if (inFlight || fired > 1) { pendingTick = true; pendingSource = 'interval' }
          }
        }
        await check(`step=${step}`)
      }
      vi.useRealTimers()
    }
  })
})
