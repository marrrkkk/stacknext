import { describe, expect, it } from 'vitest'
import type { DiagnosticAction } from '@stacknext/core'
import { actionHref, actionLabel } from '../src/findingLinks'

const traceId = 'a'.repeat(32)

function action(overrides: Partial<DiagnosticAction> = {}): DiagnosticAction {
  return {
    summary: 'pointer',
    route: '/api/slow',
    method: 'GET',
    traceId,
    queryFingerprint: null,
    count: 1,
    totalMs: 100,
    suggestedView: 'request',
    ...overrides,
  }
}

describe('actionHref', () => {
  it('opens the request trace for request pointers', () => {
    expect(actionHref(action(), 'diag-1')).toBe(`/traces/${traceId}`)
    expect(actionLabel(action())).toBe('Open request')
  })

  it('opens a query shape when a fingerprint is present', () => {
    const a = action({ suggestedView: 'query', queryFingerprint: 'fp-123' })
    expect(actionHref(a, 'diag-1')).toBe('/database/fp-123')
    expect(actionLabel(a)).toBe('Open query')
  })

  it('opens the trace database tab when only a trace is known', () => {
    expect(actionHref(action({ suggestedView: 'query' }), 'diag-1')).toBe(
      `/traces/${traceId}?tab=database`,
    )
  })

  it('opens the error tab for error pointers', () => {
    expect(actionHref(action({ suggestedView: 'error' }), 'diag-1')).toBe(
      `/traces/${traceId}?tab=errors`,
    )
  })

  it('falls back to the finding detail when no target is available', () => {
    expect(actionHref(undefined, 'diag-1')).toBe('/diagnostics/diag-1')
    expect(actionHref(action({ suggestedView: 'request', traceId: null }), 'diag-1')).toBe(
      '/diagnostics/diag-1',
    )
  })
})
