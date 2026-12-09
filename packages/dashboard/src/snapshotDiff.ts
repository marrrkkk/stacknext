import type {
  DatabaseQueryListItem,
  ErrorListItem,
  SnapshotDetailResponse,
  TraceSummary,
} from '@stacknext/core'
import { queryShapeId } from './sql'

/**
 * A deterministic, report-only diff between two frozen redacted snapshots.
 * No score is computed and no causality is implied — only added, removed and
 * changed counts and labels. Snapshots are never replayed into a live store.
 */
export interface SnapshotDiffRow {
  key: string
  label: string
  before: number | null
  after: number | null
  status: 'added' | 'removed' | 'changed' | 'unchanged'
}

export interface SnapshotDiff {
  beforeId: string
  afterId: string
  traces: SnapshotDiffRow[]
  queryShapes: SnapshotDiffRow[]
  errorGroups: SnapshotDiffRow[]
  summary: {
    traces: { added: number; removed: number; changed: number }
    queryShapes: { added: number; removed: number; changed: number }
    errorGroups: { added: number; removed: number; changed: number }
  }
}

function keyedCounts<T>(
  before: T[],
  after: T[],
  keyOf: (item: T) => string,
  labelOf: (item: T) => string,
  metricOf: (item: T) => number,
): SnapshotDiffRow[] {
  const beforeKeys = new Map<string, T>()
  const afterKeys = new Map<string, T>()
  const beforeAgg = new Map<string, { count: number; total: number }>()
  const afterAgg = new Map<string, { count: number; total: number }>()
  for (const item of before) {
    const key = keyOf(item)
    beforeKeys.set(key, item)
    const agg = beforeAgg.get(key) ?? { count: 0, total: 0 }
    agg.count += 1
    agg.total += metricOf(item)
    beforeAgg.set(key, agg)
  }
  for (const item of after) {
    const key = keyOf(item)
    afterKeys.set(key, item)
    const agg = afterAgg.get(key) ?? { count: 0, total: 0 }
    agg.count += 1
    agg.total += metricOf(item)
    afterAgg.set(key, agg)
  }
  const keys = [...new Set([...beforeAgg.keys(), ...afterAgg.keys()])].sort()
  return keys.map((key) => {
    const b = beforeAgg.get(key)
    const a = afterAgg.get(key)
    const label = labelOf(afterKeys.get(key) ?? beforeKeys.get(key)!)
    const beforeValue = b?.count ?? null
    const afterValue = a?.count ?? null
    let status: SnapshotDiffRow['status']
    if (!b) status = 'added'
    else if (!a) status = 'removed'
    else if (b.total !== a.total || b.count !== a.count) status = 'changed'
    else status = 'unchanged'
    return { key, label, before: beforeValue, after: afterValue, status }
  })
}

function summarize(rows: SnapshotDiffRow[]): {
  added: number
  removed: number
  changed: number
} {
  return {
    added: rows.filter((row) => row.status === 'added').length,
    removed: rows.filter((row) => row.status === 'removed').length,
    changed: rows.filter((row) => row.status === 'changed').length,
  }
}

function traceKey(trace: TraceSummary): string {
  return trace.traceId
}

function queryKey(query: DatabaseQueryListItem): string {
  return queryShapeId(query.sql)
}

function errorKeyError(error: ErrorListItem): string {
  return error.fingerprint
}

/** Deterministic diff of two frozen snapshots. Input order does not affect the result. */
export function diffSnapshots(before: SnapshotDetailResponse, after: SnapshotDetailResponse): SnapshotDiff {
  const traces = keyedCounts(
    before.traces,
    after.traces,
    traceKey,
    (trace) => trace.request?.route ?? trace.rootName,
    (trace) => trace.durationMs,
  )
  const queryShapes = keyedCounts(
    before.databaseQueries,
    after.databaseQueries,
    queryKey,
    (query) => `${query.databaseSystem} ${query.operation ?? ''}`.trim(),
    () => 0,
  )
  const errorGroups = keyedCounts(
    before.errors,
    after.errors,
    errorKeyError,
    (error) => `${error.name}: ${error.message.slice(0, 60)}`,
    () => 1,
  )
  return {
    beforeId: before.snapshot.id,
    afterId: after.snapshot.id,
    traces,
    queryShapes,
    errorGroups,
    summary: {
      traces: summarize(traces),
      queryShapes: summarize(queryShapes),
      errorGroups: summarize(errorGroups),
    },
  }
}

export const SNAPSHOT_DIFF_LIMITATIONS = [
  'This is a report-only diff of two frozen redacted snapshots, not a regression verdict.',
  'Snapshots are not replayed into the live collector and their findings are not recomputed.',
  'Query shapes are compared by occurrence count only; unmeasured durations are never treated as zero.',
]
