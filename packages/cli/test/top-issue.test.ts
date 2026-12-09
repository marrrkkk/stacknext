import { describe, expect, it } from 'vitest'
import type { OverviewResponse } from '@stacknext/core'
import { formatTopIssue, topIssueFromOverview } from '../src/top-issue.js'

function overview(items: unknown[] = []): OverviewResponse | null {
  return {
    diagnosticOverview: {
      generatedAt: 1,
      engineVersion: '0',
      ruleSetVersion: 2,
      sample: {
        firstEventTime: null,
        lastEventTime: null,
        retentionMs: 600_000,
        requests: 1,
        spans: 1,
        errors: 0,
        databaseQueries: 0,
        connected: true,
        connectedInstances: 1,
      },
      counts: {
        total: items.length,
        bySeverity: { info: 0, warning: items.length, error: 0 },
        byCategory: { database: 0, http: 0, performance: 1, errors: 0, runtime: 0 },
        byStatus: { observed: items.length, possible: 0, 'insufficient-evidence': 0 },
      },
      topFindings: [],
      limitations: [],
      brief: {
        generatedAt: 1,
        totalFindings: items.length,
        limit: 5,
        deduplicated: 0,
        truncated: 0,
        notes: [],
        items: items as never,
      },
    },
  } as unknown as OverviewResponse
}

const item = {
  rank: 1,
  id: 'diag-1',
  ruleId: 'slow-request',
  category: 'performance',
  severity: 'warning',
  status: 'observed',
  title: 'Slow requests: GET /api/slow',
  reason: 'warning · observed',
  action: {
    summary: 'slow',
    route: '/api/slow',
    method: 'GET',
    traceId: 'a'.repeat(32),
    queryFingerprint: null,
    count: 1,
    totalMs: 840,
    suggestedView: 'request',
  },
}

describe('topIssueFromOverview', () => {
  it('returns null and an honest waiting line when there is no evidence', () => {
    expect(topIssueFromOverview(null)).toBeNull()
    expect(formatTopIssue(null, 'http://127.0.0.1:4400')).toContain('waiting')
  })

  it('derives the top ranked issue from the shared brief', () => {
    const issue = topIssueFromOverview(overview([item]))
    expect(issue?.rank).toBe(1)
    expect(issue?.title).toContain('/api/slow')
    expect(issue?.view).toBe('request')
    const line = formatTopIssue(issue, 'http://127.0.0.1:4400')
    expect(line).toContain('#1')
    expect(line).toContain('/diagnostics')
  })
})
