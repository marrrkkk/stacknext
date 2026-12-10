import type { ReactElement } from 'react'
import type {
  DatabaseQueryListItem,
  DiagnosticFinding,
} from '@stacknext/core'
import type { ComparisonMetricRef } from '../../api'
import {
  Badge,
  Card,
  CopyButton,
  EmptyState,
  KeyValue,
  Loading,
  PropertiesRail,
  Select,
  StatCard,
  StatStrip,
  shortId,
} from '../../components/ui'
import { CollapsibleCard } from '../../components/details'
import { DurationValue, SqlBlock, Unmeasured } from '../../components/details'
import { RelativeTime } from '../../components/details'
import { formatDuration, formatNumber, plural } from '../../format'
import {
  REGRESSION_SEVERITY_TONE,
  REGRESSION_STATUS_TONE,
  formatMetricValue,
  formatMetricDelta,
} from '../RegressionScenarios'
import { Icon } from '../../components/Icon'
import {
  durationStats,
  groupQueriesByTrace,
  queryShapeSummary,
} from '../../sql'
import { EXECUTION_PAGE, findingTone, routeLabel } from './query-helpers'

export function QueryStatStrip({
  summary,
  stats,
  p95Hint,
}: {
  summary: ReturnType<typeof queryShapeSummary>
  stats: ReturnType<typeof durationStats>
  p95Hint: string
}): ReactElement {
  return (
<StatStrip five>
        <StatCard
          label="Executions"
          value={formatNumber(summary.executions)}
          hint={`${formatNumber(summary.measured)} measured · ${formatNumber(summary.unmeasured)} unmeasured`}
        />
        <StatCard
          label="Median duration"
          value={<DurationValue ms={stats.median} />}
          hint={p95Hint}
        />
        <StatCard
          label="Min duration"
          value={<DurationValue ms={stats.min} />}
          hint="fastest measured execution"
        />
        <StatCard
          label="Max duration"
          value={<DurationValue ms={stats.max} />}
          hint="slowest measured execution"
        />
        <StatCard
          label="Traces"
          value={formatNumber(summary.traces)}
          hint={`${plural(summary.routes, 'route')} · ${summary.sources.join(', ') || 'source unknown'}`}
        />
      </StatStrip>
  )
}

export function NormalizedSqlCard({ shapeSql }: { shapeSql: string }): ReactElement {
  return (
<Card
            title="Normalized SQL"
            subtitle="Literals and bind values are removed before this shape is displayed. The stored SQL is never changed."
            actions={<Badge tone="muted">read-only</Badge>}
          >
            <SqlBlock sql={shapeSql} />
          </Card>
  )
}

export function ExecutionsCard({
  visibleGroupsFinal,
  shownExecutions,
  filteredCount,
  totalGroups,
  route,
  routes,
  onRouteChange,
  onClearRoute,
  expanded,
  onShowAllChange,
  onNavigate,
}: {
  visibleGroupsFinal: Array<{
    group: ReturnType<typeof groupQueriesByTrace>[number]
    queries: DatabaseQueryListItem[]
  }>
  shownExecutions: number
  filteredCount: number
  totalGroups: number
  route: string
  routes: Array<[string, number]>
  onRouteChange: (value: string) => void
  onClearRoute: () => void
  expanded: boolean
  onShowAllChange: (value: string) => void
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<Card
            title="Executions"
            subtitle="Grouped by the trace that resolved the query; order inside each group is chronological."
            meta={
              <span className="tabular">
                {formatNumber(shownExecutions)} of {formatNumber(filteredCount)}
              </span>
            }
            actions={
              <Select
                label="Filter executions by route"
                value={route}
                onChange={onRouteChange}
                options={[
                  { value: '', label: 'All routes' },
                  ...routes.map(([key, count]) => ({
                    value: key,
                    label: `${routeLabel(key === '__uncorrelated__' ? null : key)} (${count})`,
                  })),
                ]}
              />
            }
            padded={false}
          >
            {totalGroups === 0 ? (
              <div className="card__inner">
                <EmptyState
                  compact
                  icon="database"
                  title="No executions match this route"
                  description="Clear the route filter to see every execution in the shape."
                  action={
                    <button
                      type="button"
                      className="button button--secondary button--small"
                      onClick={onClearRoute}
                    >
                      Clear route filter
                    </button>
                  }
                />
              </div>
            ) : (
              <>
                <div className="query-groups">
                  {visibleGroupsFinal.map(({ group, queries }) => {
                    const groupStats = durationStats(queries)
                    return (
                      <section className="query-group" key={group.traceId ?? 'uncorrelated'}>
                        <div className="query-group__head">
                          <div className="query-group__main">
                            <div className="query-group__title">
                              <span>{routeLabel(group.route)}</span>
                              {group.traceId ? (
                                <button
                                  type="button"
                                  className="link mono"
                                  title={group.traceId}
                                  onClick={() => onNavigate(`/traces/${group.traceId}`)}
                                >
                                  trace {shortId(group.traceId)}
                                </button>
                              ) : (
                                <Badge tone="muted">no trace</Badge>
                              )}
                            </div>
                            <div className="query-group__meta">
                              <span>{plural(group.queries.length, 'execution')}</span>
                              <span>
                                total{' '}
                                {group.totalMs === null ? (
                                  <Unmeasured label="unmeasured" />
                                ) : (
                                  formatDuration(group.totalMs)
                                )}
                              </span>
                              <span>
                                median <DurationValue ms={groupStats.median} />
                              </span>
                              {groupStats.measured < group.queries.length && (
                                <span className="muted">
                                  {plural(group.queries.length - groupStats.measured, 'missing duration')}
                                </span>
                              )}
                            </div>
                          </div>
                          {group.traceId && (
                            <button
                              type="button"
                              className="button button--ghost button--small"
                              onClick={() => onNavigate(`/traces/${group.traceId}`)}
                            >
                              Open trace <Icon name="arrow-right" size={13} />
                            </button>
                          )}
                        </div>
                        <div className="query-group__body">
                          <div className="execution-list">
                            {queries.map((query) => (
                              <div className="execution-row" key={query.id}>
                                <span
                                  className="execution-row__sql"
                                  title={`${query.source} · ${query.success ? 'success' : 'failed'}`}
                                >
                                  {query.source}
                                  {query.errorMessage ? ` · ${query.errorMessage}` : ''}
                                </span>
                                <span className="execution-row__duration">
                                  <DurationValue ms={query.durationMs} />
                                </span>
                                <span className="execution-row__time">
                                  <RelativeTime timestamp={query.timestamp} />
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </section>
                    )
                  })}
                </div>
                {!expanded && shownExecutions < filteredCount && (
                  <div className="shape-more">
                    <button
                      type="button"
                      className="button button--secondary button--small"
                      onClick={() => onShowAllChange('all')}
                    >
                      Show {Math.min(EXECUTION_PAGE, filteredCount - shownExecutions)} more
                      <Icon name="chevron-down" size={14} />
                    </button>
                  </div>
                )}
                {expanded && filteredCount > EXECUTION_PAGE && (
                  <div className="shape-more">
                    <button
                      type="button"
                      className="button button--ghost button--small"
                      onClick={() => onShowAllChange('')}
                    >
                      Show fewer
                    </button>
                  </div>
                )}
              </>
            )}
          </Card>
  )
}

export function RelatedFindingsCard({
  findings,
  isLoading,
  showLoading,
  onNavigate,
}: {
  findings: DiagnosticFinding[]
  isLoading: boolean
  showLoading: boolean
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<Card
            title="Related findings"
            subtitle="Deterministic findings that reference these traces in the current sample."
            meta={
              isLoading ? (
                <span className="muted">loading…</span>
              ) : (
                <span className="tabular">{formatNumber(findings.length)}</span>
              )
            }
          >
            {showLoading ? (
              <Loading rows={2} label="Loading related findings" />
            ) : findings.length === 0 ? (
              <p className="muted">
                No diagnostic finding references these traces. This is an absence of
                evidence in the current sample, not proof that the query is healthy.
              </p>
            ) : (
              <div className="stack stack--tight">
                {findings.map((finding) => (
                  <button
                    type="button"
                    key={finding.id}
                    className="list-row list-row--no-leading"
                    onClick={() => onNavigate(`/diagnostics/${finding.id}`)}
                    aria-label={`Open finding ${finding.title}`}
                    title={finding.title}
                  >
                    <span className="list-row__text">
                      <span className="list-row__primary">{finding.title}</span>
                      <span className="list-row__secondary">
                        {finding.ruleId} · {finding.route ?? 'no route'} ·{' '}
                        {finding.status}
                      </span>
                    </span>
                    <span className="list-row__meta">
                      <Badge tone={findingTone(finding.severity)}>
                        {finding.severity}
                      </Badge>
                    </span>
                    <span className="list-row__chevron" aria-hidden="true">
                      <Icon name="chevron-right" size={14} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
  )
}

export function ComparisonsCard({
  comparisons,
  shapeId,
  onNavigate,
}: {
  comparisons: ComparisonMetricRef[]
  shapeId: string
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<CollapsibleCard
              title="In comparisons"
              description="Query-duration metrics that reference this normalized shape. Comparisons are report-only."
              meta={<span className="tabular">{formatNumber(comparisons.length)}</span>}
              defaultOpen={false}
              storageKey={`database-shape:${shapeId}:comparisons`}
            >
              <div className="stack stack--tight">
                {comparisons.map((ref) => (
                  <div className="evidence-block" key={`${ref.comparison.id}:${ref.metric.key}`}>
                    <div className="evidence-block__top">
                      <button
                        type="button"
                        className="link"
                        onClick={() => onNavigate(`/comparisons/${ref.comparison.id}`)}
                      >
                        {shortId(ref.comparison.id)}
                      </button>
                      <Badge tone={REGRESSION_STATUS_TONE[ref.metric.status]}>
                        {ref.metric.status}
                      </Badge>
                      <Badge tone={REGRESSION_SEVERITY_TONE[ref.metric.severity]}>
                        {ref.metric.severity}
                      </Badge>
                      <span className="muted">{ref.scenarioTitle}</span>
                    </div>
                    <div className="execution-row">
                      <span className="execution-row__sql">
                        baseline {formatMetricValue(ref.metric, ref.metric.baselineValue)} ·
                        candidate {formatMetricValue(ref.metric, ref.metric.candidateValue)}
                      </span>
                      <span className="execution-row__duration">
                        {formatMetricDelta(ref.metric)}
                      </span>
                      <span className="execution-row__time">
                        {ref.metric.note ??
                          plural(ref.metric.sampleCount, 'sample')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleCard>
  )
}

export function DetailRail({
  title,
  summary,
  shapeId,
  filtered,
  routes,
  onNavigate,
}: {
  title: { operation: string; tables: string[] }
  summary: ReturnType<typeof queryShapeSummary>
  shapeId: string
  filtered: DatabaseQueryListItem[]
  routes: Array<[string, number]>
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<PropertiesRail>
          <Card title="Details">
            <KeyValue
              entries={[
                { label: 'Operation', value: title.operation, mono: true },
                {
                  label: 'Tables',
                  value: title.tables.length > 0 ? title.tables.join(', ') : '—',
                  mono: true,
                  emptyReason: 'The normalized SQL did not expose a table name.',
                },
                { label: 'System', value: summary.systems.join(', ') },
                {
                  label: 'Sources',
                  value: summary.sources.join(', ') || 'unknown',
                },
                {
                  label: 'First seen',
                  value: <RelativeTime timestamp={summary.firstSeen} />,
                },
                {
                  label: 'Last seen',
                  value: <RelativeTime timestamp={summary.lastSeen} />,
                },
                {
                  label: 'Executions',
                  value: formatNumber(summary.executions),
                  numeric: true,
                },
                {
                  label: 'Measured',
                  value: formatNumber(summary.measured),
                  numeric: true,
                },
                {
                  label: 'Unmeasured',
                  value: formatNumber(summary.unmeasured),
                  numeric: true,
                },
                {
                  label: 'Failures',
                  value: formatNumber(summary.failed),
                  numeric: true,
                },
              ]}
            />
          </Card>

          <Card
            title="Fingerprint"
            subtitle="Client-derived from the same SQL normalization as diagnostics"
          >
            <div className="stack">
              <div className="fingerprint">
                <code>{shapeId}</code>
                <CopyButton value={shapeId} label="Copy shape id" small />
              </div>
              <p className="muted">
                The collector does not store a shape id. This identity is derived
                locally from the redacted SQL and is stable for the current
                normalization version.
              </p>
            </div>
          </Card>

          <Card title="Seen in" subtitle="Traces that executed this shape">
            {summary.traces === 0 ? (
              <p className="muted">No query in this shape resolved to a trace.</p>
            ) : (
              <div className="stack stack--tight">
                {[
                  ...new Set(
                    filtered
                      .map((item) => item.resolvedTraceId)
                      .filter((value): value is string => Boolean(value)),
                  ),
                ]
                  .slice(0, 8)
                  .map((traceId) => (
                    <button
                      type="button"
                      key={traceId}
                      className="link mono"
                      title={traceId}
                      onClick={() => onNavigate(`/traces/${traceId}`)}
                    >
                      {shortId(traceId)}
                    </button>
                  ))}
              </div>
            )}
            {summary.routes > 0 && (
              <div className="badge-row" style={{ marginTop: 'var(--sp-3)' }}>
                {routes
                  .filter(([key]) => key !== '__uncorrelated__')
                  .slice(0, 4)
                  .map(([key]) => (
                    <Badge tone="muted" key={key} title={key}>
                      {key}
                    </Badge>
                  ))}
              </div>
            )}
          </Card>

          <Card title="Limitations" subtitle="What this view cannot prove">
            <ul className="notes-list">
              <li>
                The shape is derived from stored SQL after redaction. Literals and
                bind values are removed and are never shown.
              </li>
              <li>
                Executions are read by paging the existing database API, up to the
                store cap. Older rows may be absent.
              </li>
              <li>
                Null durations stay unmeasured. Statistics use measured values only
                and do not imply a performance target.
              </li>
              <li>
                Related findings are deterministic heuristics over the current
                sample, not a confirmed root cause.
              </li>
              <li>
                Comparison references are report-only and may be inconclusive when
                either side has no measured duration.
              </li>
            </ul>
          </Card>
        </PropertiesRail>
  )
}
