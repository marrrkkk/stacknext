import { describe, expect, it } from 'vitest'
import { formatDiagnosticDetail } from '../src/commands/diagnose.js'
import type { DiagnosticDetailResponse } from '@stacknext/core'

function detail(sourceHint?: string): DiagnosticDetailResponse {
  return {
    finding: {
      id: 'diag-aaaaaaaa-bbbbbbbb',
      ruleId: 'error-fingerprint',
      ruleVersion: 2,
      category: 'errors',
      severity: 'error',
      status: 'observed',
      title: 'Request error',
      summary: 'one error',
      detail: 'detail',
      route: '/api/error',
      method: 'GET',
      traceIds: ['a'.repeat(32)],
      affectedTraceCount: 1,
      firstSeen: 1,
      lastSeen: 2,
      fingerprint: 'fp',
      evidence: {
        traceIds: [],
        spans: [],
        queries: [],
        errors: [
          {
            id: 'error-1',
            name: 'Error',
            message: 'boom',
            timestamp: 2,
            fingerprint: 'fp',
            traceId: 'a'.repeat(32),
            ...(sourceHint ? { sourceHint } : {}),
          },
        ],
        contributors: [],
        traces: [],
        measurements: [],
      },
      verification: [],
      limitations: [],
      action: {
        summary: 'one error',
        route: '/api/error',
        method: 'GET',
        traceId: 'a'.repeat(32),
        queryFingerprint: null,
        count: 1,
        totalMs: null,
        suggestedView: 'error',
      },
    },
    trace: null,
  }
}

describe('formatDiagnosticDetail action and source hint', () => {
  it('renders the action pointer as a next look', () => {
    const text = formatDiagnosticDetail(detail())
    expect(text).toContain('Next look')
    expect(text).toContain('open error')
  })

  it('renders a redacted relative source hint when present', () => {
    const text = formatDiagnosticDetail(detail('app/api/error/route.ts:42'))
    expect(text).toContain('source app/api/error/route.ts:42')
  })

  it('omits the source line entirely when no hint was derived', () => {
    const text = formatDiagnosticDetail(detail())
    expect(text).not.toContain('source ')
  })
})
