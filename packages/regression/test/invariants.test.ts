import { describe, expect, it } from 'vitest'
import type { StackNextSpan, TraceDetail } from '@stacknext/core'
import {
  compareBaseline,
  computeRegressionStats,
  createRunId,
  scenarioIdentity,
  verifyTraceCorrelation,
  type Baseline,
  type CapturedSample,
  type CapturedScenario,
  type CapturedTrace,
  type EnvironmentSnapshot,
  type TestRun,
} from '../src/index.js'
import { mulberry32, int, pick, chance } from './property-support.js'

/**
 * Regression-comparison invariants (boundaries.md: proven correlation,
 * deterministic medians/thresholds, inconclusive on ambiguity). Several
 * encode the exact historical rules: no time-window fallback, null
 * durations never zero, incomplete samples force inconclusive.
 */

const ENVIRONMENT: EnvironmentSnapshot = {
  nodeVersion: 'v24.0.0',
  nextVersion: '16.4.3',
  platform: 'linux',
  arch: 'x64',
  runtime: 'nodejs',
  databases: ['drizzle'],
  instrumentation: { verbose: false, verboseSource: 'disabled', captureFetch: true, captureErrors: true },
  sdkVersion: '0.6.1',
  diagnostics: { ruleSetVersion: 3 },
  playwrightVersion: '1.58.2',
}

const pad = (v: number, l: number) => v.toString(16).padStart(l, '0')

function makeTrace(durationMs: number, queryDurationMs: number | null = 5): CapturedTrace {
  return {
    traceId: 'a'.repeat(32),
    injectedSpanId: 'b'.repeat(16),
    key: 'GET|/api/items|BaseServer.handleRequest',
    method: 'GET',
    route: '/api/items',
    rootName: 'BaseServer.handleRequest',
    statusCode: 200,
    durationMs,
    spanCount: 1,
    errorCount: 0,
    databaseQueryCount: 1,
    fetchCount: 0,
    spans: [
      {
        key: 'internal|server|BaseServer.handleRequest|BaseServer.handleRequest',
        name: 'BaseServer.handleRequest',
        kind: 'server',
        category: 'framework',
        durationMs,
        status: 'ok',
      },
    ],
    queries: [
      { key: 'sql:abc', shape: 'select * from items', durationMs: queryDurationMs, source: 'drizzle', success: true },
    ],
    errors: [],
  }
}

function makeSample(
  index: number,
  durationMs: number,
  opts: { incomplete?: boolean; queryDurationMs?: number | null } = {},
): CapturedSample {
  return {
    id: `smp-${pad(index + 1, 16)}`,
    status: 'passed',
    expectedStatus: 'passed',
    retry: 0,
    repeatEachIndex: 0,
    durationMs,
    capturedAt: 1_000 + index,
    correlation: opts.incomplete
      ? { status: 'incomplete', reasons: ['injected-parent-not-found'], traces: [makeTrace(durationMs)] }
      : { status: 'verified', reasons: [], traces: [makeTrace(durationMs, opts.queryDurationMs)] },
    findings: [],
  }
}

function makeScenario(title: string, samples: CapturedSample[]): CapturedScenario {
  return {
    identity: scenarioIdentity({ title, file: 'tests/items.spec.ts', project: 'chromium', annotation: title }),
    samples,
    findings: [],
    notes: [],
    limitations: [],
  }
}

function makeRun(scenarios: CapturedScenario[], environment = ENVIRONMENT): TestRun {
  return {
    format: 'stacknext-test-run',
    version: 1,
    id: createRunId(),
    name: 'capture',
    projectName: 'demo',
    status: 'completed',
    createdAt: 1_000,
    completedAt: 1_500,
    command: { executable: 'pnpm', args: ['exec', 'playwright', 'test'], exitCode: 0, signal: null, durationMs: 500 },
    environment,
    collector: { version: '0.6.1', connected: true },
    scenarios,
    warnings: [],
    notes: [],
    limitations: [],
    stats: computeRegressionStats(scenarios),
  }
}

function makeBaseline(scenarios: CapturedScenario[], environment = ENVIRONMENT): Baseline {
  return {
    format: 'stacknext-baseline',
    version: 1,
    id: `base-${'2'.repeat(16)}`,
    name: 'main',
    projectName: 'demo',
    createdAt: 2_000,
    sourceRunId: createRunId(),
    environment,
    scenarios,
    warnings: [],
    notes: [],
    limitations: [],
    stats: computeRegressionStats(scenarios),
  }
}

function samplesWithDuration(rng: () => number, base: number, count = 4): CapturedSample[] {
  return Array.from({ length: count }, (_, i) => makeSample(i, base + int(rng, -5, 5)))
}

const META = { id: `cmp-${'3'.repeat(16)}`, now: 5_000 }

describe('regression comparison invariants (property)', () => {
  it('is deterministic and does not mutate its inputs', () => {
    const rng = mulberry32(11)
    const baseline = makeBaseline([makeScenario('loads items', samplesWithDuration(rng, 100))])
    const candidate = makeRun([makeScenario('loads items', samplesWithDuration(rng, 130))])
    const baselineBefore = structuredClone(baseline)
    const candidateBefore = structuredClone(candidate)
    const first = compareBaseline(baseline, candidate, {}, META)
    const second = compareBaseline(baseline, candidate, {}, META)
    expect(second).toEqual(first)
    expect(baseline).toEqual(baselineBefore)
    expect(candidate).toEqual(candidateBefore)
  })

  it('identical sides neither regress nor improve', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const rng = mulberry32(seed * 17)
      const scenarios = [
        makeScenario('loads items', samplesWithDuration(rng, 100)),
        makeScenario('loads other', samplesWithDuration(rng, 250)),
      ]
      const baseline = makeBaseline(structuredClone(scenarios))
      const candidate = makeRun(scenarios)
      const comparison = compareBaseline(baseline, candidate, {}, META)
      expect(comparison.summary.regressed, `seed=${seed}`).toBe(0)
      expect(comparison.summary.improved, `seed=${seed}`).toBe(0)
      for (const scenario of comparison.scenarios) {
        for (const metric of scenario.metrics) {
          if (metric.kind === 'duration') expect(metric.status).not.toBe('regressed')
        }
      }
    }
  })

  it('matching is by stable keys, not ids, order or timestamps', () => {
    const rng = mulberry32(23)
    const left = makeScenario('loads items', samplesWithDuration(rng, 100))
    const right = makeScenario('loads other', samplesWithDuration(rng, 300))
    const baseline = makeBaseline([structuredClone(left), structuredClone(right)])
    const candidateScenarios = [structuredClone(right), structuredClone(left)]
    for (const scenario of candidateScenarios) {
      scenario.samples.reverse()
      scenario.samples.forEach((sample, index) => {
        sample.capturedAt = 99_000 + index * 7
      })
    }
    const candidate = { ...makeRun(candidateScenarios), id: createRunId(), createdAt: 777_000 }
    const ordered = compareBaseline(baseline, makeRun([left, right]), {}, META)
    const shuffled = compareBaseline(baseline, candidate, {}, META)
    const byKey = (c: typeof ordered) =>
      c.scenarios
        .map((s) => [s.scenarioId, s.metrics.map((m) => `${m.key}=${m.status}`).sort().join(',')].join(':'))
        .sort()
    expect(byKey(shuffled)).toEqual(byKey(ordered))
    expect(shuffled.summary).toEqual(ordered.summary)
  })

  it('raising duration thresholds only removes regressions', () => {
    const rng = mulberry32(37)
    const baseline = makeBaseline([makeScenario('loads items', samplesWithDuration(rng, 100, 6))])
    const candidate = makeRun([makeScenario('loads items', samplesWithDuration(rng, 160, 6))])
    const regressedKeys = (options: Parameters<typeof compareBaseline>[2]) =>
      new Set(
        compareBaseline(baseline, candidate, options, META)
          .scenarios.flatMap((s) => s.metrics)
          .filter((m) => m.kind === 'duration' && m.status === 'regressed')
          .map((m) => m.key),
      )
    let previous: Set<string> | null = null
    for (const durationRegressionPct of [0, 10, 25, 50, 100, 10_000]) {
      const current = regressedKeys({ durationRegressionPct })
      if (previous) for (const key of current) expect(previous.has(key)).toBe(true)
      previous = current
    }
    previous = null
    for (const durationRegressionMs of [0, 10, 30, 61, 10_000]) {
      const current = regressedKeys({ durationRegressionMs })
      if (previous) for (const key of current) expect(previous.has(key)).toBe(true)
      previous = current
    }
  })

  it('extreme duration changes flip regressed/improved when swapped', () => {
    const baseline = makeBaseline([makeScenario('loads items', samplesWithDuration(mulberry32(1), 100))])
    const candidateRun = makeRun([makeScenario('loads items', samplesWithDuration(mulberry32(2), 400))])
    const forward = compareBaseline(baseline, candidateRun, {}, META)
    const regressed = forward.scenarios
      .flatMap((s) => s.metrics)
      .filter((m) => m.kind === 'duration' && m.status === 'regressed')
      .map((m) => m.key)
    expect(regressed.length).toBeGreaterThan(0)

    const swappedBaseline = makeBaseline(structuredClone(candidateRun.scenarios))
    const swappedCandidate = makeRun(structuredClone(baseline.scenarios))
    const reversed = compareBaseline(swappedBaseline, swappedCandidate, {}, META)
    const improved = new Set(
      reversed.scenarios
        .flatMap((s) => s.metrics)
        .filter((m) => m.kind === 'duration' && m.status === 'improved')
        .map((m) => m.key),
    )
    for (const key of regressed) expect(improved.has(key), key).toBe(true)
  })

  it('incomplete samples and environment drift force inconclusive', () => {
    const rng = mulberry32(41)
    const baseScenarios = [makeScenario('loads items', samplesWithDuration(rng, 100))]
    // Incomplete candidate sample -> scenario inconclusive with reason.
    const candidateScenarios = structuredClone(baseScenarios)
    candidateScenarios[0]!.samples.push(makeSample(99, 100, { incomplete: true }))
    const withIncomplete = compareBaseline(
      makeBaseline(structuredClone(baseScenarios)),
      makeRun(candidateScenarios),
      {},
      META,
    )
    expect(withIncomplete.scenarios[0]!.status).toBe('inconclusive')
    expect(withIncomplete.scenarios[0]!.reasons.join(' ')).toContain('candidate-incomplete-samples')

    // Environment drift -> inconclusive unless explicitly ignored.
    for (let seed = 1; seed <= 6; seed += 1) {
      const driftRng = mulberry32(seed * 53)
      const drifted: EnvironmentSnapshot = {
        ...structuredClone(ENVIRONMENT),
        nodeVersion: pick(driftRng, ['v22.0.0', 'v24.1.0', 'v20.9.0']),
      }
      const comparison = compareBaseline(
        makeBaseline(structuredClone(baseScenarios)),
        makeRun(structuredClone(baseScenarios), drifted),
        {},
        META,
      )
      expect(comparison.scenarios[0]!.status, `seed=${seed}`).toBe('inconclusive')
      expect(comparison.environment.compatible).toBe(false)
      const ignored = compareBaseline(
        makeBaseline(structuredClone(baseScenarios)),
        makeRun(structuredClone(baseScenarios), drifted),
        { ignoreEnvironment: true },
        META,
      )
      expect(ignored.environment.ignored).toBe(true)
      expect(ignored.scenarios[0]!.status).not.toBe('inconclusive')
    }
  })

  it('null query durations are inconclusive, never zero or regressed', () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      const rng = mulberry32(seed * 67)
      const baselineSamples = samplesWithDuration(rng, 100)
      const candidateSamples = Array.from({ length: 4 }, (_, i) =>
        makeSample(i, 500, { queryDurationMs: chance(rng, 0.5) ? null : 500 }),
      )
      const comparison = compareBaseline(
        makeBaseline([makeScenario('loads items', baselineSamples)]),
        makeRun([makeScenario('loads items', candidateSamples)]),
        {},
        META,
      )
      const queryMetrics = comparison.scenarios
        .flatMap((s) => s.metrics)
        .filter((m) => m.key.startsWith('query-duration:'))
      for (const metric of queryMetrics) {
        if (metric.unmeasured) {
          expect(metric.status, `seed=${seed}`).toBe('inconclusive')
          expect(metric.delta).toBeNull()
        }
      }
    }
  })
})

describe('verifyTraceCorrelation invariants (property)', () => {
  const TRACE = 'a'.repeat(32)
  const INJECTED = 'b'.repeat(16)

  function spanWithParent(parentSpanId: string | undefined, spanId = 'c'.repeat(16)): StackNextSpan {
    return {
      traceId: TRACE,
      spanId,
      ...(parentSpanId ? { parentSpanId } : {}),
      name: 'BaseServer.handleRequest',
      kind: 'server',
      startTime: 1,
      endTime: 2,
      durationMs: 1,
      status: 'unset',
      serviceName: 'app',
      attributes: {},
      events: [],
      resource: {},
      receivedAt: 3,
    }
  }

  it('verifies exactly when trace matches and a span is parented to the injected span', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const rng = mulberry32(seed * 71)
      const traceMatches = chance(rng, 0.7)
      const caseVariant = chance(rng, 0.3)
      const detailTraceId = traceMatches
        ? caseVariant
          ? TRACE.toUpperCase()
          : TRACE
        : 'f'.repeat(32)
      const linked = chance(rng, 0.5)
      const spans: StackNextSpan[] = []
      const spanCount = int(rng, 0, 4)
      for (let i = 0; i < spanCount; i += 1) {
        const parentChoices = [undefined, INJECTED, 'd'.repeat(16), INJECTED.toUpperCase()]
        spans.push(spanWithParent(pick(rng, parentChoices), pad(i + 1, 16)))
      }
      if (linked && spans.length === 0) spans.push(spanWithParent(INJECTED))
      if (linked && spans.length > 0) spans[0] = spanWithParent(INJECTED, spans[0]!.spanId)
      const detail = {
        traceId: detailTraceId,
        spans,
      } as unknown as TraceDetail
      const linkedActual = spans.some(
        (s) => s.parentSpanId?.toLowerCase() === INJECTED.toLowerCase(),
      )
      const expected =
        traceMatches && spans.length > 0 && linkedActual
      expect(verifyTraceCorrelation(detail, TRACE, INJECTED).verified, `seed=${seed}`).toBe(expected)
    }
  })

  it('never verifies by time proximity alone', () => {
    const detail = {
      traceId: TRACE,
      spans: [spanWithParent('d'.repeat(16))],
    } as unknown as TraceDetail
    // Same trace, perfectly timed, but the parent is not the injected span.
    expect(verifyTraceCorrelation(detail, TRACE, INJECTED)).toEqual({
      verified: false,
      reason: 'injected-parent-not-found',
    })
  })
})
