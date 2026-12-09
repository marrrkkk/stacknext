import { useMemo } from 'react'
import type { DatabaseQueryListItem } from '@stacknext/core'
import { api } from '../api'
import { useAsync } from '../hooks'
import {
  Badge,
  CopyButton,
  ErrorState,
  Loading,
  PageHeader,
  StatGridSkeleton,
  shortId,
} from '../components/ui'
import {
  Notice,
  RefreshButton,
  RelativeTime,
  useUrlParam,
} from '../components/details'
import {
  formatDuration,
  formatNumber,
  plural,
} from '../format'
import {
  durationStats,
  groupQueriesByTrace,
  normalizeSql,
  queryShapeId,
  queryShapeSummary,
  queryTitle,
} from '../sql'
import {
  EXECUTION_PAGE,
  EMPTY_EXTRAS,
  routeKey,
  type ShapeExtras,
} from './database-query/query-helpers'
import {
  ComparisonsCard,
  DetailRail,
  ExecutionsCard,
  NormalizedSqlCard,
  QueryStatStrip,
  RelatedFindingsCard,
} from './database-query/sections'

export function DatabaseQueryDetailPage({
  shapeId,
  onNavigate,
}: {
  shapeId: string
  onNavigate: (path: string) => void
}): React.ReactElement {
  const [route, setRoute] = useUrlParam('route', '')
  const state = useAsync(
    (signal) => api.databaseShape(shapeId, signal),
    `database-shape:${shapeId}`,
    0,
    10_000,
  )

  const loadedKey = state.data ? `${shapeId}:${state.data.items.length}` : 'idle'
  const extras = useAsync<ShapeExtras>(
    async (signal) => {
      const items = state.data?.items ?? []
      if (items.length === 0) return EMPTY_EXTRAS
      const traceIds = items
        .map((item) => item.resolvedTraceId)
        .filter((value): value is string => Boolean(value))
      const [diagnostics, comparisons] = await Promise.all([
        traceIds.length > 0 ? api.diagnosticsForTraces(traceIds, signal) : null,
        api.recentComparisonMetrics(4, signal).catch((error: unknown) => {
          if (signal.aborted) throw error
          return []
        }),
      ])
      return { diagnostics, comparisons }
    },
    `database-shape-extras:${loadedKey}`,
    0,
    15_000,
  )
  const reloadAll = (): void => {
    state.reload()
    extras.reload()
  }

  const items = useMemo(() => state.data?.items ?? [], [state.data?.items])
  const shapeSql = items[0]?.sql ?? ''
  const title = useMemo(() => queryTitle(shapeSql), [shapeSql])
  const routes = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of items) {
      const key = routeKey(item.route)
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return [...map.entries()].sort((left, right) => right[1] - left[1])
  }, [items])
  const filtered = useMemo(
    () =>
      route
        ? items.filter((item) => routeKey(item.route) === route)
        : items,
    [items, route],
  )
  const summary = useMemo(() => queryShapeSummary(items), [items])
  const stats = useMemo(() => durationStats(items), [items])
  const groups = useMemo(() => groupQueriesByTrace(filtered), [filtered])
  const visibleGroups = useMemo(() => {
    let remaining = EXECUTION_PAGE
    const result: Array<{ group: (typeof groups)[number]; queries: DatabaseQueryListItem[] }> = []
    for (const group of groups) {
      if (remaining <= 0) break
      const queries = group.queries.slice(0, remaining)
      result.push({ group, queries })
      remaining -= queries.length
    }
    return result
  }, [groups])
  const [showAll, setShowAll] = useUrlParam('rows', '')
  const expanded = showAll === 'all'
  const visibleGroupsFinal = useMemo(() => {
    if (expanded) return groups.map((group) => ({ group, queries: group.queries }))
    return visibleGroups
  }, [expanded, groups, visibleGroups])
  const shownExecutions = visibleGroupsFinal.reduce(
    (total, entry) => total + entry.queries.length,
    0,
  )

  const relatedFindings = useMemo(() => {
    const traceIds = new Set(
      items
        .map((item) => item.resolvedTraceId)
        .filter((value): value is string => Boolean(value)),
    )
    const shapeFingerprint = queryShapeId(shapeSql)
    return (extras.data?.diagnostics?.items ?? []).filter(
      (finding) =>
        finding.traceIds.some((traceId) => traceIds.has(traceId)) ||
        finding.evidence.queries.some(
          (query) => query.sqlFingerprint === shapeFingerprint,
        ),
    )
  }, [extras.data?.diagnostics?.items, items, shapeSql])
  const normalizedShape = useMemo(() => normalizeSql(shapeSql), [shapeSql])
  const relatedComparisons = (extras.data?.comparisons ?? []).filter((ref) =>
    ref.metric.queryFingerprint === normalizedShape,
  )

  const back = {
    label: 'Database',
    onClick: () => onNavigate('/database'),
    trail: shortId(shapeId),
  }

  if (state.loading && !state.data) {
    return (
      <>
        <PageHeader detail title="Query shape" back={back} />
        <StatGridSkeleton count={5} five />
        <Loading rows={6} label="Loading query shape" />
      </>
    )
  }

  if (state.error && !state.data) {
    return (
      <>
        <PageHeader detail title="Query shape" back={back} />
        <ErrorState message={state.error} onRetry={state.reload} />
      </>
    )
  }

  if (!state.data) return <Loading />

  if (items.length === 0) {
    return (
      <>
        <PageHeader
          detail
          title={
            <>
              Query shape <span className="mono">{shortId(shapeId)}</span>
            </>
          }
          back={back}
          eyebrow="Database"
        />
        <Notice
          tone="muted"
          icon="database"
          title="This query shape is not in the current sample"
          action={
            <div className="button-row">
              <button
                type="button"
                className="button button--secondary button--small"
                onClick={() => onNavigate('/database')}
              >
                Back to database
              </button>
              <RefreshButton onClick={reloadAll} loading={state.loading} />
            </div>
          }
        >
          The shape may have aged out of the retention window or the query may use
          literals that normalize to a different identity. Nothing is repaired or
          guessed; open the database list to inspect the current sample.
        </Notice>
      </>
    )
  }

  const headerTitle = title.table ? (
    <>
      <span className="mono">{title.operation}</span>
      <span className="detail-meta__dot" aria-hidden="true">
        ·
      </span>
      <span className="detail-title__text">{title.table}</span>
    </>
  ) : (
    <>
      <span className="detail-title__text">Query shape</span>
      <span className="mono muted">{shortId(shapeId)}</span>
    </>
  )

  const meta = (
    <>
      <span>{plural(summary.executions, 'execution')}</span>
      <span className="detail-meta__dot" aria-hidden="true">
        ·
      </span>
      <span>{plural(summary.traces, 'trace')}</span>
      <span className="detail-meta__dot" aria-hidden="true">
        ·
      </span>
      <span>{plural(summary.routes, 'route')}</span>
      <span className="detail-meta__dot" aria-hidden="true">
        ·
      </span>
      <span>
        first seen <RelativeTime timestamp={summary.firstSeen} />
      </span>
      <span className="detail-meta__dot" aria-hidden="true">
        ·
      </span>
      <span>
        last seen <RelativeTime timestamp={summary.lastSeen} />
      </span>
    </>
  )

  const p95Hint =
    stats.p95 !== null
      ? `p95 ${formatDuration(stats.p95)} · measured only`
      : `${formatNumber(stats.measured)} measured · p95 needs 20`

  return (
    <>
      <PageHeader
        detail
        back={back}
        eyebrow="Database · normalized shape"
        title={headerTitle}
        detailAside={
          <>
            <Badge tone="accent">{summary.systems.join(', ')}</Badge>
            <Badge tone="muted">normalized SQL</Badge>
            {summary.failed > 0 && (
              <Badge tone="bad">{plural(summary.failed, 'failure')}</Badge>
            )}
          </>
        }
        description={meta}
        actions={
          <>
            <CopyButton value={shapeId} label="Copy shape id" primary />
            <RefreshButton onClick={reloadAll} loading={state.loading} />
          </>
        }
      />

      <QueryStatStrip summary={summary} stats={stats} p95Hint={p95Hint} />

      {summary.unmeasured > 0 && (
        <Notice
          tone="muted"
          icon="info"
          title={`${plural(summary.unmeasured, 'execution')} without a measured duration`}
        >
          The adapter reported a null duration. Null stays unmeasured and is never
          displayed as <code>0 ms</code>; min, median, max and p95 use measured
          values only.
        </Notice>
      )}

      {state.data.truncated && (
        <Notice
          tone="warn"
          icon="database"
          title="Only part of the store was scanned"
        >
          The collector holds {formatNumber(state.data.total)} queries and this view
          reads at most {formatNumber(state.data.scanned)} of them. The execution
          list may omit older matches.
        </Notice>
      )}

      <div className="layout">
        <div className="layout__main">
          <NormalizedSqlCard shapeSql={shapeSql} />

          <ExecutionsCard
            visibleGroupsFinal={visibleGroupsFinal}
            shownExecutions={shownExecutions}
            filteredCount={filtered.length}
            totalGroups={groups.length}
            route={route}
            routes={routes}
            onRouteChange={(value) => {
              setRoute(value)
              setShowAll('')
            }}
            onClearRoute={() => setRoute('')}
            expanded={expanded}
            onShowAllChange={(value) => setShowAll(value)}
            onNavigate={onNavigate}
          />

          <RelatedFindingsCard
            findings={relatedFindings}
            isLoading={extras.loading}
            showLoading={extras.loading && !extras.data}
            onNavigate={onNavigate}
          />

          {relatedComparisons.length > 0 && (
            <ComparisonsCard
              comparisons={relatedComparisons}
              shapeId={shapeId}
              onNavigate={onNavigate}
            />
          )}
        </div>

        <DetailRail
          title={title}
          summary={summary}
          shapeId={shapeId}
          filtered={filtered}
          routes={routes}
          onNavigate={onNavigate}
        />
      </div>
    </>
  )
}
