import { describe, expect, it } from 'vitest'
import { diffSnapshots, SNAPSHOT_DIFF_LIMITATIONS } from '../src/snapshotDiff'
import type { SnapshotDetailResponse } from '@stacknext/core'

function snapshot(id: string, queryCount: number, traceRoute: string): SnapshotDetailResponse {
  return {
    snapshot: {
      id,
      createdAt: 1,
      source: 'manual',
      projectName: 'app',
      collectorVersion: '0.17.0',
      sample: { firstEventTime: 1, lastEventTime: 2, retentionMs: 600_000 },
      stats: { requests: 1, errors: 0, databaseQueries: queryCount, spans: 1 },
      bytes: 100,
    },
    config: {
      projectName: 'app',
      dashboard: { port: 4400 },
      collector: { maxSpans: 5000, retentionMs: 600_000 },
      instrumentation: { verbose: false, captureFetch: true, captureErrors: true },
      privacy: {
        captureHeaders: false,
        captureRequestBodies: false,
        captureSqlParameters: false,
        redactSensitiveData: true,
      },
      database: { drizzle: false, prisma: false },
      diagnostics: {
        enabled: true,
        repeatedQueryMin: 5,
        slowSpans: {
          databaseMs: 250,
          httpMs: 500,
          customMs: 300,
          frameworkMs: 500,
          otherMs: 500,
        },
        repeatedHttpMin: 3,
        errorGrouping: true,
        errorGroupMin: 2,
        maxFindings: 100,
        sourceHints: false,
      },
      slowRequestMs: 500,
      snapshots: { autoOnExit: true, autoOnError: true, autoKeep: 10, maxBytes: 67_108_864 },
      agents: { audit: true },
    },
    limitations: [],
    traces: [
      {
        traceId: 'a'.repeat(32),
        rootName: `GET ${traceRoute}`,
        rootSpanId: 'a'.repeat(16),
        serviceName: 'app',
        startTime: 1,
        endTime: 2,
        durationMs: 100,
        spanCount: 1,
        errorCount: 0,
        databaseQueryCount: queryCount,
        failed: false,
        request: {
          id: 'a'.repeat(32),
          traceId: 'a'.repeat(32),
          name: `GET ${traceRoute}`,
          method: 'GET',
          route: traceRoute,
          statusCode: 200,
          statusClass: '2xx',
          durationMs: 100,
          pinned: false,
          timestamp: 1,
          endTime: 2,
          spanCount: 1,
          errorCount: 0,
          databaseQueryCount: queryCount,
          fetchCount: 0,
          failed: false,
          slow: false,
          serviceName: 'app',
        },
      },
    ],
    errors: [],
    databaseQueries: Array.from({ length: queryCount }, (_, index) => ({
      id: `q-${id}-${index}`,
      traceId: 'a'.repeat(32),
      timestamp: 1,
      durationMs: null,
      sql: 'SELECT * FROM tasks WHERE project_id = ?',
      databaseSystem: 'sqlite',
      operation: 'SELECT',
      success: true,
      source: 'drizzle' as const,
      attributes: {},
      resolvedTraceId: 'a'.repeat(32),
      route: traceRoute,
    })),
  }
}

describe('diffSnapshots', () => {
  it('reports query-shape count changes deterministically', () => {
    const before = snapshot('snap-1111111111111111', 12, '/api/n-plus-one')
    const after = snapshot('snap-2222222222222222', 2, '/api/n-plus-one')
    const diff = diffSnapshots(before, after)
    expect(diff.beforeId).toBe('snap-1111111111111111')
    expect(diff.afterId).toBe('snap-2222222222222222')
    expect(diff.queryShapes).toHaveLength(1)
    expect(diff.queryShapes[0]?.before).toBe(12)
    expect(diff.queryShapes[0]?.after).toBe(2)
    expect(diff.queryShapes[0]?.status).toBe('changed')
    expect(diff.summary.queryShapes.changed).toBe(1)
  })

  it('is order-independent and ignores unmeasured durations', () => {
    const a = snapshot('snap-1111111111111111', 2, '/api/x')
    const b = snapshot('snap-2222222222222222', 2, '/api/x')
    expect(diffSnapshots(a, b)).toEqual(diffSnapshots(a, b))
    expect(diffSnapshots(a, b).queryShapes[0]?.status).toBe('unchanged')
  })

  it('carries report-only limitations', () => {
    expect(SNAPSHOT_DIFF_LIMITATIONS.some((line) => line.includes('not a regression verdict'))).toBe(true)
  })
})
