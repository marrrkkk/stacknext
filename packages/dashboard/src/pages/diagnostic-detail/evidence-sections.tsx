import type { ReactElement } from 'react'
import type {
  DiagnosticContributor,
  DiagnosticErrorEvidence,
  DiagnosticQueryEvidence,
  DiagnosticSpanEvidence,
  DiagnosticTraceContext,
  DiagnosticTraceOccurrence,
} from '@stacknext/core'
import { Badge, Card } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { DurationValue, RelativeTime } from '../../components/details'
import { formatNumber, plural, truncate } from '../../format'
import { shortId } from '../../components/ui'
import { durationStats, queryShapeId, queryTitle } from '../../sql'
import { PositionStrip } from './meters'

export function SpanEvidenceCard({
  spans,
  trace,
  onNavigate,
}: {
  spans: DiagnosticSpanEvidence[]
  trace: DiagnosticTraceContext | null
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<Card
              title="Span evidence"
              subtitle="Bounded to the spans attached to this finding. Grouped by trace."
              meta={<span className="tabular">{plural(spans.length, 'span')}</span>}
              padded={false}
            >
              <div className="stack">
                {trace && (
                  <div style={{ padding: 'var(--sp-4)' }}>
                    <PositionStrip trace={trace} spans={spans} />
                  </div>
                )}
                <div className="table-scroll">
                  <table className="table table--compact">
                    <thead>
                      <tr>
                        <th>Span</th>
                        <th>Category / phase</th>
                        <th className="numeric">Duration</th>
                        <th className="numeric">Self time</th>
                        <th>Status</th>
                        <th>Trace</th>
                      </tr>
                    </thead>
                    <tbody>
                      {spans.map((span) => (
                        <tr key={`${span.traceId}:${span.spanId}`}>
                          <td>
                            <div className="route-cell" title={span.name}>
                              {span.name}
                            </div>
                            <div className="sub-cell mono" title={span.spanId}>
                              {shortId(span.spanId)}
                              {span.nextSpanType ? ` · ${span.nextSpanType}` : ''}
                            </div>
                          </td>
                          <td>
                            <Badge tone="muted">{span.category}</Badge>
                            {span.nextPhase && (
                              <div className="sub-cell">{span.nextPhase}</div>
                            )}
                          </td>
                          <td className="numeric">
                            <DurationValue ms={span.durationMs} />
                          </td>
                          <td className="numeric">
                            {span.selfDurationMs === undefined ? (
                              <span className="muted">—</span>
                            ) : (
                              <DurationValue ms={span.selfDurationMs} />
                            )}
                          </td>
                          <td>
                            <Badge tone={span.status === 'error' ? 'bad' : 'muted'}>
                              {span.status}
                            </Badge>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="link mono"
                              title={span.traceId}
                              onClick={() => onNavigate(`/traces/${span.traceId}`)}
                            >
                              {shortId(span.traceId)}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
  )
}

export function QueryEvidenceCard({
  queries,
  onNavigate,
}: {
  queries: DiagnosticQueryEvidence[]
  onNavigate: (path: string) => void
}): ReactElement {
  const queryGroups = new Map<
    string,
    { shape: string; queries: DiagnosticQueryEvidence[] }
  >()
  for (const query of queries) {
    // Group by the bounded shape fingerprint; display the bounded preview.
    const key = query.sqlFingerprint
    const existing = queryGroups.get(key)
    if (existing) existing.queries.push(query)
    else queryGroups.set(key, { shape: query.sqlPreview, queries: [query] })
  }
  return (
<Card
              title="Query evidence"
              subtitle="Normalized SQL shapes only. Literals and bind values are removed."
              meta={<span className="tabular">{plural(queryGroups.size, 'shape')}</span>}
              padded={false}
            >
              <div className="query-groups">
                {[...queryGroups.values()].map((group) => {
                  const stats = durationStats(
                    group.queries.map((query) => ({ durationMs: query.durationMs })),
                  )
                  const title = queryTitle(group.shape)
                  // The evidence fingerprint is the dashboard shape id
                  // (same fingerprint(['sql-shape', shape]) construction).
                  const shapeId = group.queries[0]?.sqlFingerprint ?? queryShapeId(group.shape)
                  return (
                    <section className="query-group" key={shapeId}>
                      <div className="query-group__head">
                        <div className="query-group__main">
                          <div className="query-group__title">
                            <span className="mono">{title.operation}</span>
                            {title.table && <span>{title.table}</span>}
                            <Badge tone="accent">{group.queries[0]?.databaseSystem}</Badge>
                          </div>
                          <code className="query-group__sql" title={group.shape}>
                            {group.shape}
                          </code>
                          <div className="query-group__meta">
                            <span>{plural(group.queries.length, 'execution')}</span>
                            <span>
                              median <DurationValue ms={stats.median} />
                            </span>
                            {stats.measured < group.queries.length && (
                              <span>
                                {plural(group.queries.length - stats.measured, 'missing duration')}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="query-group__stats">
                          <button
                            type="button"
                            className="button button--secondary button--small"
                            onClick={() => onNavigate(`/database/${shapeId}`)}
                          >
                            Open shape <Icon name="arrow-right" size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="query-group__body">
                        <div className="execution-list">
                          {group.queries.map((query) => (
                            <div className="execution-row" key={query.id}>
                              <span className="execution-row__sql" title={query.sqlPreview}>
                                {query.success ? 'success' : 'failed'}
                                {query.traceId ? ` · trace ${shortId(query.traceId)}` : ''}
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
                        <div className="button-row" style={{ marginTop: 'var(--sp-2)' }}>
                          {group.queries[0]?.traceId && (
                            <button
                              type="button"
                              className="button button--ghost button--small"
                              onClick={() =>
                                onNavigate(
                                  `/traces/${group.queries[0]?.traceId}?tab=database`,
                                )
                              }
                            >
                              Open trace database tab
                            </button>
                          )}
                        </div>
                      </div>
                    </section>
                  )
                })}
              </div>
            </Card>
  )
}

export function ContributorsCard({
  contributors,
  onNavigate,
}: {
  contributors: DiagnosticContributor[]
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<Card
              title="Self-time contributors"
              subtitle="Self time subtracts the union of direct child span intervals. It attributes time; it does not prove causality."
              meta={
                <span className="tabular">
                  {plural(contributors.length, 'contributor')}
                </span>
              }
              padded={false}
            >
              <div className="table-scroll">
                <table className="table table--compact">
                  <thead>
                    <tr>
                      <th>Contributor</th>
                      <th>Category / phase</th>
                      <th className="numeric">Self time</th>
                      <th className="numeric">Duration</th>
                      <th>Trace</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contributors.map((contributor, index) => (
                      <tr key={`${contributor.traceId ?? ''}:${contributor.spanId ?? ''}:${index}`}>
                        <td>
                          <div className="route-cell" title={contributor.label}>
                            {contributor.label}
                          </div>
                          {contributor.spanId && (
                            <div className="sub-cell mono" title={contributor.spanId}>
                              {shortId(contributor.spanId)}
                            </div>
                          )}
                        </td>
                        <td>
                          <Badge tone="muted">{contributor.category}</Badge>
                          {contributor.phase && (
                            <div className="sub-cell">{contributor.phase}</div>
                          )}
                        </td>
                        <td className="numeric">
                          <DurationValue ms={contributor.selfMs} />
                        </td>
                        <td className="numeric">
                          {contributor.durationMs === undefined ? (
                            <span className="muted">—</span>
                          ) : (
                            <DurationValue ms={contributor.durationMs} />
                          )}
                        </td>
                        <td>
                          {contributor.traceId ? (
                            <button
                              type="button"
                              className="link mono"
                              title={contributor.traceId}
                              onClick={() => onNavigate(`/traces/${contributor.traceId}`)}
                            >
                              {shortId(contributor.traceId)}
                            </button>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
  )
}

export function TraceOccurrencesCard({
  occurrences,
  onNavigate,
}: {
  occurrences: DiagnosticTraceOccurrence[]
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<Card
              title="Trace occurrences"
              subtitle="Grouped evidence across traces. Occurrence counts and durations are bounded samples."
              meta={
                <span className="tabular">
                  {plural(occurrences.length, 'trace')}
                </span>
              }
              padded={false}
            >
              <div className="table-scroll">
                <table className="table table--compact">
                  <thead>
                    <tr>
                      <th>Trace</th>
                      <th className="numeric">Occurrences</th>
                      <th>Contributor</th>
                      <th className="numeric">Duration</th>
                      <th>Last seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {occurrences.map((occurrence) => (
                      <tr key={occurrence.traceId}>
                        <td>
                          <button
                            type="button"
                            className="link mono"
                            title={occurrence.traceId}
                            onClick={() => onNavigate(`/traces/${occurrence.traceId}`)}
                          >
                            {shortId(occurrence.traceId)}
                          </button>
                        </td>
                        <td className="numeric tabular">{formatNumber(occurrence.occurrences)}</td>
                        <td>
                          <span className="muted">{occurrence.contributor ?? '—'}</span>
                        </td>
                        <td className="numeric">
                          {occurrence.durationMs === undefined ? (
                            <span className="muted">—</span>
                          ) : (
                            <DurationValue ms={occurrence.durationMs} />
                          )}
                        </td>
                        <td>
                          <RelativeTime timestamp={occurrence.timestamp} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
  )
}

export function ErrorEvidenceCard({
  errors,
  onNavigate,
}: {
  errors: DiagnosticErrorEvidence[]
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<Card
              title="Error evidence"
              subtitle="Latest occurrences in this group."
              meta={<span className="tabular">{plural(errors.length, 'error')}</span>}
              padded={false}
            >
              <ul className="error-list">
                {errors.map((error) => (
                  <li key={error.id}>
                    <button type="button" onClick={() => onNavigate(`/errors/${error.id}`)}>
                      <span className="error-list__name">{error.name}</span>
                      <span className="error-list__message">{truncate(error.message, 220)}</span>
                      <span className="error-list__meta">
                        {error.route ?? 'unknown route'} · <RelativeTime timestamp={error.timestamp} />
                        {error.routeType ? ` · ${error.routeType}` : ''}
                        {error.renderType ? ` · ${error.renderType}` : ''}
                        {error.statusCode === undefined ? '' : ` · HTTP ${error.statusCode}`}
                        {error.sourceHint ? ` · source ${error.sourceHint}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
  )
}
