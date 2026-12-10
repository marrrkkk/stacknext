import { useState } from 'react'
import type { SnapshotDetailResponse } from '@stacknext/core'
import { api } from '../api'
import { Badge, Card, EmptyState, ErrorState, Loading } from './ui'
import {
  diffSnapshots,
  SNAPSHOT_DIFF_LIMITATIONS,
  type SnapshotDiff,
  type SnapshotDiffRow,
} from '../snapshotDiff'

function DiffRows({ rows }: { rows: SnapshotDiffRow[] }): React.ReactElement | null {
  const visible = rows.filter((row) => row.status !== 'unchanged').slice(0, 10)
  if (visible.length === 0) return null
  return (
    <ul className="snapshot-diff__rows">
      {visible.map((row) => (
        <li key={row.key}>
          <Badge
            tone={
              row.status === 'added'
                ? 'good'
                : row.status === 'removed'
                  ? 'bad'
                  : 'warn'
            }
          >
            {row.status}
          </Badge>{' '}
          <span>{row.label}</span>{' '}
          <span className="mono muted">
            {row.before ?? 0} → {row.after ?? 0}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Report-only diff of this snapshot against another frozen snapshot. It never
 * replays either snapshot into the live store and never computes a score.
 */
export function SnapshotDiffCard({
  current,
}: {
  current: SnapshotDetailResponse
}): React.ReactElement {
  const [otherId, setOtherId] = useState('')
  const [diff, setDiff] = useState<SnapshotDiff | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const compare = async (): Promise<void> => {
    const id = otherId.trim()
    if (!id || id === current.snapshot.id) return
    setLoading(true)
    setError(null)
    try {
      const other = await api.snapshot(id)
      setDiff(diffSnapshots(other, current))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setDiff(null)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card
      title="Compare with another snapshot"
      subtitle="Report-only diff of two frozen, redacted samples"
      footer={<span>Not a regression verdict. Use `stacknext check` for a deterministic gate.</span>}
    >
      <div className="snapshot-diff__controls">
        <input
          type="text"
          value={otherId}
          onChange={(event) => setOtherId(event.target.value)}
          placeholder="snap-xxxxxxxxxxxxxxxx"
          aria-label="Other snapshot id"
          className="input"
        />
        <button
          type="button"
          className="button button--secondary button--small"
          onClick={() => void compare()}
          disabled={loading || otherId.trim() === '' || otherId.trim() === current.snapshot.id}
        >
          {loading ? 'Comparing…' : 'Compare'}
        </button>
      </div>
      {error ? <ErrorState message={error} /> : null}
      {loading ? <Loading /> : null}
      {diff ? (
        <div className="snapshot-diff__result">
          <p className="muted">
            Traces +{diff.summary.traces.added} / −{diff.summary.traces.removed} / ~
            {diff.summary.traces.changed} · Query shapes +
            {diff.summary.queryShapes.added} / −{diff.summary.queryShapes.removed} / ~
            {diff.summary.queryShapes.changed} · Error groups +
            {diff.summary.errorGroups.added} / −{diff.summary.errorGroups.removed} / ~
            {diff.summary.errorGroups.changed}
          </p>
          <DiffRows rows={diff.queryShapes} />
          <DiffRows rows={diff.traces} />
          <DiffRows rows={diff.errorGroups} />
          {diff.queryShapes.every((row) => row.status === 'unchanged') &&
          diff.traces.every((row) => row.status === 'unchanged') &&
          diff.errorGroups.every((row) => row.status === 'unchanged') ? (
            <EmptyState compact icon="compare" title="No differences" description="The two snapshots have the same redacted shapes and counts." />
          ) : null}
          {SNAPSHOT_DIFF_LIMITATIONS.map((line) => (
            <p key={line} className="muted">
              · {line}
            </p>
          ))}
        </div>
      ) : null}
    </Card>
  )
}
