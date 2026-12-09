import { describe, expect, it } from 'vitest'
import {
  buildDiagnosticBrief,
  deriveFindingAction,
  type DiagnosticFinding,
} from '../src/index.js'

function finding(overrides: Partial<DiagnosticFinding> = {}): DiagnosticFinding {
  return {
    id: 'diag-aaaaaaaa-bbbbbbbb',
    ruleId: 'slow-request',
    ruleVersion: 2,
    category: 'performance',
    severity: 'warning',
    status: 'possible',
    title: 'Slow request',
    summary: 'GET /api/slow exceeded threshold',
    detail: 'detail',
    route: '/api/slow',
    method: 'GET',
    traceIds: ['a'.repeat(32)],
    affectedTraceCount: 1,
    firstSeen: 100,
    lastSeen: 200,
    fingerprint: 'fp1',
    evidence: {
      traceIds: ['a'.repeat(32)],
      spans: [],
      queries: [],
      errors: [],
      contributors: [],
      traces: [{ traceId: 'a'.repeat(32), timestamp: 100, occurrences: 1, durationMs: 840 }],
      measurements: [],
    },
    verification: [],
    limitations: [],
    ...overrides,
  }
}

describe('deriveFindingAction', () => {
  it('derives a bounded action from sanitized finding fields', () => {
    const action = deriveFindingAction(finding())
    expect(action.summary).toBe('GET /api/slow exceeded threshold')
    expect(action.route).toBe('/api/slow')
    expect(action.method).toBe('GET')
    expect(action.traceId).toBe('a'.repeat(32))
    expect(action.count).toBe(1)
    expect(action.totalMs).toBe(840)
    expect(action.suggestedView).toBe('request')
  })

  it('maps query and error rules to their suggested view', () => {
    expect(deriveFindingAction(finding({ ruleId: 'n-plus-one-queries' })).suggestedView).toBe('query')
    expect(
      deriveFindingAction(finding({ ruleId: 'error-fingerprint' })).suggestedView,
    ).toBe('error')
  })
})

describe('buildDiagnosticBrief', () => {
  it('ranks by severity then status then recency without a score', () => {
    const brief = buildDiagnosticBrief(
      [
        finding({ id: 'diag-11111111-11111111', fingerprint: 'fp-1', severity: 'warning', lastSeen: 300, status: 'possible' }),
        finding({ id: 'diag-22222222-22222222', fingerprint: 'fp-2', severity: 'error', lastSeen: 100, status: 'observed' }),
      ],
      { generatedAt: 42 },
    )
    expect(brief.items.map((item) => item.id)).toEqual([
      'diag-22222222-22222222',
      'diag-11111111-11111111',
    ])
    expect(brief.items.map((item) => item.rank)).toEqual([1, 2])
    expect(brief.generatedAt).toBe(42)
    expect(brief.totalFindings).toBe(2)
    expect(brief.items[0]?.action.summary).toBeTruthy()
  })

  it('deduplicates by rule + fingerprint + route and reports the count', () => {
    const a = finding({ id: 'diag-aaaaaaaa-aaaaaaaa' })
    const b = finding({ id: 'diag-bbbbbbbb-bbbbbbbb' })
    const brief = buildDiagnosticBrief([a, b])
    expect(brief.items).toHaveLength(1)
    expect(brief.deduplicated).toBe(1)
    expect(brief.notes.some((note) => note.includes('duplicate'))).toBe(true)
  })

  it('caps the list at the bounded limit and reports truncation', () => {
    const items = Array.from({ length: 9 }, (_, index) =>
      finding({
        id: `diag-0000000${index}-00000000`,
        fingerprint: `fp${index}`,
        lastSeen: 100 + index,
      }),
    )
    const brief = buildDiagnosticBrief(items, { limit: 3 })
    expect(brief.items).toHaveLength(3)
    expect(brief.limit).toBe(3)
    expect(brief.truncated).toBe(6)
    expect(brief.notes.some((note) => note.includes('full list'))).toBe(true)
  })

  it('is deterministic for identical input', () => {
    const items = [
      finding({ id: 'diag-aaaaaaaa-aaaaaaaa', lastSeen: 100 }),
      finding({ id: 'diag-bbbbbbbb-bbbbbbbb', lastSeen: 200, severity: 'error' }),
    ]
    expect(buildDiagnosticBrief(items)).toEqual(buildDiagnosticBrief(items))
  })

  it('uses an existing action when the finding already carries one', () => {
    const item = finding()
    item.action = {
      summary: 'custom pointer',
      route: item.route,
      method: item.method,
      traceId: item.traceIds[0] ?? null,
      queryFingerprint: null,
      count: 7,
      totalMs: 12,
      suggestedView: 'query',
    }
    const brief = buildDiagnosticBrief([item])
    expect(brief.items[0]?.action.summary).toBe('custom pointer')
    expect(brief.items[0]?.action.count).toBe(7)
  })
})
