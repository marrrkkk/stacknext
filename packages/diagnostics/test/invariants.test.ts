import { describe, expect, it } from 'vitest'
import type { DiagnosticReport } from '@stacknext/core'
import {
  generateDiagnosticReport,
  type DiagnosticEngineOptions,
} from '../src/engine.js'
import { mulberry32, pick, chance } from './property-support.js'
import { config, error, query, request, snapshot, span } from './fixtures.js'

/**
 * Engine invariants (boundaries.md: deterministic, bounded, re-sanitized
 * evidence). The giant-input and secret cases encode regressions found by
 * property probing: unbounded sqlFingerprint evidence and an unsanitized
 * span name interpolated into slow-request detail text.
 */

const SECRET = 'hunter2-super-secret'

function options(overrides: Partial<DiagnosticEngineOptions> = {}): DiagnosticEngineOptions {
  return {
    projectName: 'invariants',
    collectorVersion: 'test',
    config: config().diagnostics,
    slowRequestMs: 500,
    generatedAt: 42,
    connected: true,
    connectedInstances: 1,
    ...overrides,
  }
}

function pad(value: number, length: number): string {
  return value.toString(16).padStart(length, '0')
}

function randomSnapshot(rng: () => number, nasty = false) {
  const spans = []
  const requests = []
  const queries = []
  const errors = []
  // The secret lives in query values, userinfo, literals and messages —
  // the fields the redaction contract covers. (A secret literally embedded
  // in a route *path segment* is indistinguishable from a real route and
  // is captured by design; the contract strips queries/fragments/auth.)
  const route = nasty ? `/api/test?token=${SECRET}` : '/api/test'
  for (let t = 0; t < 12; t += 1) {
    const traceId = pad(t + 1, 32)
    const rootId = pad((t + 1) * 10, 16)
    const start = 1_000_000 + t * 1_000
    const duration = pick(rng, [50, 900, 2_000])
    spans.push(
      span({
        traceId,
        spanId: rootId,
        name: nasty ? `GET ${route} ${'n'.repeat(5_000)}` : 'GET /api/test',
        startTime: start,
        durationMs: duration,
        endTime: start + duration,
        route,
        statusCode: t % 5 === 0 ? 500 : 200,
        nextSpanName: nasty ? `fetch https://user:${SECRET}@x.test/p?token=${SECRET}` : undefined,
      }),
    )
    requests.push(
      request({
        id: traceId,
        traceId,
        timestamp: start,
        durationMs: duration,
        endTime: start + duration,
        route,
        statusCode: t % 5 === 0 ? 500 : 200,
        failed: t % 5 === 0,
        slow: duration >= 500,
      }),
    )
    // A slow, secret-bearing child span: exercises slow-span + slow-request
    // contributor text paths.
    spans.push(
      span({
        traceId,
        spanId: pad((t + 1) * 10 + 1, 16),
        parentSpanId: rootId,
        name: nasty
          ? `fetch https://user:${SECRET}@x.test/p?token=${SECRET} ${'c'.repeat(2_000)}`
          : 'slow child',
        kind: 'client',
        startTime: start + 5,
        durationMs: 800,
        endTime: start + 805,
        route: undefined,
        nextSpanType: 'AppRender.fetch',
        attributes: nasty ? { 'http.url': `https://user:${SECRET}@x.test/p?token=${SECRET}` } : {},
      }),
    )
    const queryCount = t % 4 === 0 ? 7 : 2
    for (let q = 0; q < queryCount; q += 1) {
      queries.push(
        query({
          id: `q-${t}-${q}`,
          traceId,
          resolvedTraceId: traceId,
          spanId: rootId,
          timestamp: start + 10 + q,
          durationMs: chance(rng, 0.3) ? null : 300,
          sql: nasty
            ? `select * from t where pw = '${SECRET}' and id = ${q} ${'s'.repeat(20_000)}`
            : `select * from t where id = ${q}`,
          route,
        }),
      )
    }
    if (t % 2 === 0) {
      errors.push(
        error({
          id: `e-${t}`,
          traceId,
          resolvedTraceId: traceId,
          spanId: rootId,
          timestamp: start + 5,
          route,
          requestPath: route,
          message: nasty ? `boom password=${SECRET} ${'m'.repeat(5_000)}` : 'boom',
        }),
      )
    }
  }
  return snapshot({ spans, requests, databaseQueries: queries, errors })
}

function maxStringLength(value: unknown): number {
  if (typeof value === 'string') return value.length
  if (Array.isArray(value)) return value.reduce((m, v) => Math.max(m, maxStringLength(v)), 0)
  if (value && typeof value === 'object') {
    return Object.values(value).reduce((m, v) => Math.max(m, maxStringLength(v)), 0)
  }
  return 0
}

describe('diagnostics engine invariants (property)', () => {
  it('is deterministic: identical snapshots produce identical reports', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const rng = mulberry32(seed * 101)
      const snap = randomSnapshot(rng)
      const first = generateDiagnosticReport(snap, options())
      const second = generateDiagnosticReport(snap, options())
      expect(first, `seed=${seed}`).toEqual(second)
    }
  })

  it('finding ids are stable under snapshot array permutation', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const rng = mulberry32(seed * 202)
      const snap = randomSnapshot(rng)
      const shuffled = {
        ...snap,
        spans: [...snap.spans].reverse(),
        errors: [...snap.errors].reverse(),
        databaseQueries: [...snap.databaseQueries].reverse(),
        requests: [...snap.requests].reverse(),
      }
      const a = generateDiagnosticReport(snap, options())
      const b = generateDiagnosticReport(shuffled, options())
      expect(b.findings.map((f) => f.id).sort(), `seed=${seed}`).toEqual(
        a.findings.map((f) => f.id).sort(),
      )
      expect(b.counts).toEqual(a.counts)
    }
  })

  it('counts always reconcile with the finding list', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const rng = mulberry32(seed * 303)
      const report = generateDiagnosticReport(randomSnapshot(rng), options())
      expect(report.counts.total).toBe(report.findings.length)
      const sum = (record: Record<string, number>) =>
        Object.values(record).reduce((a, b) => a + b, 0)
      expect(sum(report.counts.bySeverity)).toBe(report.counts.total)
      expect(sum(report.counts.byCategory)).toBe(report.counts.total)
      expect(sum(report.counts.byStatus)).toBe(report.counts.total)
      expect(new Set(report.findings.map((f) => f.id)).size).toBe(report.findings.length)
    }
  })

  it('evidence stays bounded and secret-free under hostile inputs', () => {
    for (let seed = 1; seed <= 6; seed += 1) {
      const rng = mulberry32(seed * 404)
      const report = generateDiagnosticReport(randomSnapshot(rng, true), options())
      const serialized = JSON.stringify(report.findings)
      expect(serialized, `seed=${seed}`).not.toContain(SECRET)
      expect(maxStringLength(report.findings), `seed=${seed}`).toBeLessThanOrEqual(2_000)
      for (const finding of report.findings) {
        for (const evidence of finding.evidence.queries) {
          expect(evidence.sqlFingerprint).toMatch(/^[0-9a-f]{8}$/)
          expect(evidence.sqlPreview.length).toBeLessThanOrEqual(500)
        }
      }
    }
  })

  it('never treats null query durations as measured slow queries', () => {
    const traces = [0, 1, 2].map((index) => {
      const traceId = pad(index + 1, 32)
      const root = span({
        traceId,
        spanId: pad((index + 1) * 10, 16),
        startTime: 1_000_000 + index * 1_000,
        durationMs: 100,
        endTime: 1_000_100 + index * 1_000,
      })
      return { traceId, root }
    })
    const queries = traces.flatMap(({ traceId, root }) =>
      Array.from({ length: 6 }, (_, q) =>
        query({
          id: `n-${traceId}-${q}`,
          traceId,
          resolvedTraceId: traceId,
          spanId: root.spanId,
          durationMs: null,
          timestamp: root.startTime + q,
        }),
      ),
    )
    const snap = snapshot({
      spans: traces.map((t) => t.root),
      requests: traces.map((t) =>
        request({ id: t.traceId, traceId: t.traceId, durationMs: 100, timestamp: t.root.startTime }),
      ),
      databaseQueries: queries,
    })
    const report = generateDiagnosticReport(snap, options())
    for (const finding of report.findings) {
      if (finding.ruleId === 'slow-span') {
        throw new Error('null-duration queries produced a slow-span finding')
      }
      for (const evidence of finding.evidence.queries) {
        // Any query evidence that exists must preserve the null, not coerce to 0.
        if (evidence.durationMs === 0) {
          throw new Error('null duration was coerced to zero in evidence')
        }
      }
    }
  })

  it('raising the repeated-query threshold can only remove N+1 findings', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const rng = mulberry32(seed * 505)
      const snap = randomSnapshot(rng)
      const idsAt = (repeatedQueryMin: number) => {
        const cfg = config({ diagnostics: { repeatedQueryMin } }).diagnostics
        const report: DiagnosticReport = generateDiagnosticReport(
          snap,
          options({ config: cfg }),
        )
        return new Set(
          report.findings.filter((f) => f.ruleId === 'n-plus-one-queries').map((f) => f.id),
        )
      }
      const low = idsAt(2)
      const high = idsAt(50)
      for (const id of high) expect(low.has(id), `seed=${seed}`).toBe(true)
    }
  })

  it('respects maxFindings and reports truncated counts honestly', () => {
    const snap = randomSnapshot(mulberry32(606))
    const full = generateDiagnosticReport(snap, options())
    const capped = generateDiagnosticReport(
      snap,
      options({ config: { ...config().diagnostics, maxFindings: 2 } }),
    )
    expect(capped.findings.length).toBeLessThanOrEqual(2)
    if (full.findings.length > 2) {
      expect(capped.findings.length).toBe(2)
      expect(capped.counts.total).toBe(2)
    }
  })

  it('ignores control-flow errors (NEXT_NOT_FOUND) as failure evidence', () => {
    const traceId = pad(1, 32)
    const snap = snapshot({
      spans: [
        span({
          traceId,
          spanId: '1111111111111111',
          durationMs: 100,
          endTime: 1_100,
        }),
      ],
      requests: [request({ id: traceId, traceId, durationMs: 100 })],
      errors: [
        error({
          id: 'nf-1',
          traceId,
          resolvedTraceId: traceId,
          digest: 'NEXT_NOT_FOUND',
          message: 'NEXT_NOT_FOUND',
        }),
      ],
    })
    const report = generateDiagnosticReport(snap, options())
    const errorFindings = report.findings.filter(
      (f) => f.ruleId === 'error-fingerprint' && f.evidence.errors.some((e) => e.id === 'nf-1'),
    )
    expect(errorFindings).toHaveLength(0)
  })
})
