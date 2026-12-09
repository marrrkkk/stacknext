import { describe, expect, it } from 'vitest'
import {
  registryDocumentHasVersion,
  tarballName,
  registryDocumentUrl,
  registryHasVersion,
  registryVersionUrl,
  waitForRegistryVersion,
} from './release.mjs'

function response(status, body) {
  return { status, json: async () => body }
}

describe('registry URLs', () => {
  it('encodes scoped package names and adds a cache-busting nonce', () => {
    expect(registryVersionUrl('@stacknext/core', '1.2.3', 42)).toBe(
      'https://registry.npmjs.org/@stacknext%2fcore/1.2.3?t=42',
    )
    expect(registryDocumentUrl('@stacknext/dashboard', 42)).toBe(
      'https://registry.npmjs.org/@stacknext%2fdashboard?t=42',
    )
  })

  it('detects an exact version in a package document', () => {
    expect(registryDocumentHasVersion({ versions: { '1.2.3': {} } }, '1.2.3')).toBe(true)
    expect(registryDocumentHasVersion({ versions: { '1.2.3': {} } }, '1.2.4')).toBe(false)
    expect(registryDocumentHasVersion(null, '1.2.3')).toBe(false)
  })
})

describe('registry version checks', () => {
  it('accepts a version endpoint response', async () => {
    const calls = []
    const visible = await registryHasVersion('@stacknext/core', '1.2.3', {
      nonce: 42,
      fetch: async (url, options) => {
        calls.push({ url, options })
        return response(200, {})
      },
    })

    expect(visible).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://registry.npmjs.org/@stacknext%2fcore/1.2.3?t=42')
    expect(calls[0].options.headers).toEqual({ 'cache-control': 'no-cache' })
  })

  it('falls back to the package document when the version endpoint returns 404', async () => {
    const calls = []
    const visible = await registryHasVersion('@stacknext/dashboard', '0.11.0', {
      nonce: 7,
      fetch: async (url) => {
        calls.push(url)
        return url.includes('/0.11.0?')
          ? response(404, {})
          : response(200, { versions: { '0.11.0': {} } })
      },
    })

    expect(visible).toBe(true)
    expect(calls).toEqual([
      'https://registry.npmjs.org/@stacknext%2fdashboard/0.11.0?t=7',
      'https://registry.npmjs.org/@stacknext%2fdashboard?t=7',
    ])
  })

  it('reports a missing version when both registry views return 404', async () => {
    const visible = await registryHasVersion('@stacknext/dashboard', '0.11.0', {
      fetch: async () => response(404, {}),
    })
    expect(visible).toBe(false)
  })

  it('surfaces unexpected registry errors instead of treating them as missing', async () => {
    await expect(
      registryHasVersion('@stacknext/core', '1.2.3', {
        fetch: async () => response(503, {}),
      }),
    ).rejects.toThrow('HTTP 503')
  })
})

describe('registry propagation wait', () => {
  it('retries until the version appears', async () => {
    let calls = 0
    let now = 0
    const sleeps = []

    const visible = await waitForRegistryVersion(async () => ++calls >= 3, {
      waitMs: 10_000,
      intervalMs: 1_000,
      now: () => now,
      sleep: async (ms) => {
        sleeps.push(ms)
        now += ms
      },
    })

    expect(visible).toBe(true)
    expect(calls).toBe(3)
    expect(sleeps).toEqual([1_000, 1_000])
  })

  it('returns false after the deadline', async () => {
    let now = 0
    let calls = 0

    const visible = await waitForRegistryVersion(
      async () => {
        calls += 1
        return false
      },
      {
        waitMs: 1_000,
        intervalMs: 1_000,
        now: () => now,
        sleep: async (ms) => {
          now += ms
        },
      },
    )

    expect(visible).toBe(false)
    expect(calls).toBe(2)
  })

  it('rethrows the last registry error after the deadline', async () => {
    let now = 0
    let calls = 0

    await expect(
      waitForRegistryVersion(
        async () => {
          calls += 1
          throw new Error(`failure ${calls}`)
        },
        {
          waitMs: 1_000,
          intervalMs: 1_000,
          now: () => now,
          sleep: async (ms) => {
            now += ms
          },
        },
      ),
    ).rejects.toThrow('failure 2')
  })
})

describe('registry parsing properties', () => {
  // Seeded PRNG (same construction as the package property suites).
  function mulberry32(seed) {
    let state = seed >>> 0
    return () => {
      state = (state + 0x6d2b79f5) >>> 0
      let value = state
      value = Math.imul(value ^ (value >>> 15), value | 1)
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296
    }
  }

  it('registryDocumentHasVersion matches exact-key membership only', () => {
    const versionPool = ['1.2.3', '1.2.30', '1.2.3-beta.1', '0.17.0', '10.0.0', '1.2']
    for (let seed = 1; seed <= 30; seed += 1) {
      const rng = mulberry32(seed * 31)
      const present = new Set(versionPool.filter(() => rng() < 0.4))
      const document = { versions: Object.fromEntries([...present].map((v) => [v, {}])) }
      for (const candidate of [...versionPool, '9.9.9', '']) {
        const expected = Object.prototype.hasOwnProperty.call(document.versions, candidate)
        expect(registryDocumentHasVersion(document, candidate), `seed=${seed} v=${candidate}`).toBe(expected)
      }
      for (const bogus of [null, undefined, 'text', 42, [], { versions: null }, {}]) {
        expect(registryDocumentHasVersion(bogus, '1.2.3')).toBe(false)
      }
    }
  })

  it('waitForRegistryVersion attempt accounting matches the deadline model', async () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = mulberry32(seed * 17)
      const waitMs = [0, 1, 999, 1_000, 5_000, 12_345][Math.floor(rng() * 6)]
      const intervalMs = [100, 1_000, 3_000][Math.floor(rng() * 3)]
      // Drive the real function with a replay of the same outcome stream:
      // regenerate outcomes deterministically per attempt index using a
      // second RNG seeded identically, mirroring the loop arithmetic.
      const replayRng = mulberry32(seed * 91 + 7)
      const replay = []
      let modelAttempts = 0
      let modelOutcome = 'missing'
      let modelLastError = -1
      let replayClock = 0
      const replayDeadline = replayClock + waitMs
      for (;;) {
        const roll = replayRng()
        if (roll < 0.25) replay.push('error')
        else replay.push(roll < 0.45 ? 'found' : 'missing')
        modelAttempts++
        if (replay[replay.length - 1] === 'found') {
          modelOutcome = 'found'
          break
        }
        if (replayClock >= replayDeadline) break
        replayClock += intervalMs
      }
      if (modelOutcome !== 'found') {
        const lastErrorIndex = replay.lastIndexOf('error')
        modelOutcome = lastErrorIndex >= 0 ? 'error' : 'missing'
        modelLastError = lastErrorIndex
      }
      // Align the real check's RNG stream with the replay stream by
      // seeding the real check from the same seed sequence: simpler to
      // drive the real function with the precomputed replay outcomes.
      let attempt = 0
      const realCheck = async () => {
        const outcome = replay[attempt]
        attempt++
        if (outcome === 'error') throw new Error(`boom-${attempt - 1}`)
        return outcome === 'found'
      }
      let realClock = 0
      let result
      let thrown = null
      try {
        result = await waitForRegistryVersion(realCheck, {
          waitMs,
          intervalMs,
          now: () => realClock,
          sleep: async (ms) => {
            realClock += ms
          },
        })
      } catch (error) {
        thrown = error
      }
      expect(attempt, `seed=${seed} wait=${waitMs} interval=${intervalMs}`).toBe(modelAttempts)
      if (modelOutcome === 'found') {
        expect(result).toBe(true)
        expect(thrown).toBeNull()
      } else if (modelOutcome === 'error') {
        expect(result).toBeUndefined()
        expect(thrown?.message).toBe(`boom-${modelLastError}`)
      } else {
        expect(result).toBe(false)
        expect(thrown).toBeNull()
      }
    }
  })

  it('tarballName is scope-stripped, slash-free and version-suffixed', () => {
    const rng = mulberry32(97)
    const names = ['@stacknext/core', 'stacknext', '@a/b', 'plain-pkg', 'x'] // valid npm shapes: at most one slash
    for (const name of names) {
      for (let i = 0; i < 5; i++) {
        const version = `${Math.floor(rng() * 10)}.${Math.floor(rng() * 20)}.${Math.floor(rng() * 30)}`
        const result = tarballName(name, version)
        expect(result.endsWith(`-${version}.tgz`)).toBe(true)
        expect(result).not.toContain('/')
        expect(result).not.toContain('@')
      }
    }
    // Scoped and dashed spellings of the same package collide by design.
    expect(tarballName('@stacknext/core', '1.0.0')).toBe(tarballName('stacknext-core', '1.0.0'))
  })
})
