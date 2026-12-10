import type {
  DiagnosticDetailResponse,
} from '@stacknext/core'
import { api } from '../api'
import { buildCaseCommand, buildEvidencePrompt } from '../evidence'
import { useAsync } from '../hooks'
import {
  Badge,
  Card,
  CopyButton,
  ErrorState,
  ListRow,
  Loading,
  PageHeader,
  StatCard,
  StatStrip,
  StatGridSkeleton,
  shortId,
} from '../components/ui'
import {
  isMissingRecordError,
  Notice,
  RefreshButton,
  RelativeTime,
} from '../components/details'
import { ReadByAgents } from '../components/ReadByAgents'
import { Icon } from '../components/Icon'
import {
  formatDuration,
  formatNumber,
  plural,
} from '../format'
import { actionHref } from '../findingLinks'
import { SEVERITY_TONE, STATUS_TONE } from './diagnostic-detail/meters'
import {
  ContributorsCard,
  ErrorEvidenceCard,
  QueryEvidenceCard,
  SpanEvidenceCard,
  TraceOccurrencesCard,
} from './diagnostic-detail/evidence-sections'
import {
  RelatedTraceCard,
  VerificationCard,
  WhatEvidenceShowsCard,
} from './diagnostic-detail/summary-sections'
import { DetailRail } from './diagnostic-detail/DetailRail'

export function DiagnosticDetailPage({
  diagnosticId,
  refreshKey,
  onNavigate,
}: {
  diagnosticId: string
  refreshKey: number
  onNavigate: (path: string) => void
}): React.ReactElement {
  const state = useAsync<DiagnosticDetailResponse>(
    (signal) => api.diagnostic(diagnosticId, signal),
    `diagnostic:${diagnosticId}`,
    refreshKey,
  )

  const back = {
    label: 'Diagnostics',
    onClick: () => onNavigate('/diagnostics'),
    trail: shortId(diagnosticId),
  }

  if (state.loading && !state.data) {
    return (
      <>
        <PageHeader detail title="Diagnostic" back={back} />
        <StatGridSkeleton count={5} five />
        <Loading rows={7} label="Loading finding" />
      </>
    )
  }

  if (state.error && !state.data) {
    const missing = isMissingRecordError(state.error)
    return (
      <>
        <PageHeader detail title="Diagnostic" back={back} />
        {missing ? (
          <Notice
            tone="muted"
            icon="shield"
            title="This finding is not in the current sample"
            action={
              <div className="button-row">
                <button
                  type="button"
                  className="button button--secondary button--small"
                  onClick={() => onNavigate('/diagnostics')}
                >
                  Back to diagnostics
                </button>
                <RefreshButton onClick={state.reload} loading={state.loading} />
              </div>
            }
          >
            Findings are recomputed from the current in-memory sample. A finding
            can disappear when its evidence ages out or the store changes; it is
            never reconstructed from a cached verdict.
          </Notice>
        ) : (
          <ErrorState message={state.error} onRetry={state.reload} />
        )}
      </>
    )
  }

  if (!state.data) return <Loading />

  const finding = state.data.finding
  const trace = state.data.trace
  const affectedTraceCount = finding.affectedTraceCount ?? finding.traceIds.length
  const evidenceCount =
    finding.evidence.spans.length +
    finding.evidence.queries.length +
    finding.evidence.errors.length

  return (
    <>
      <PageHeader
        detail
        back={back}
        eyebrow={`${finding.ruleId} · rule v${finding.ruleVersion}`}
        title={<span className="detail-title__text">{finding.title}</span>}
        detailAside={
          <>
            <Badge tone={SEVERITY_TONE[finding.severity]}>{finding.severity}</Badge>
            <Badge tone={STATUS_TONE[finding.status]}>{finding.status}</Badge>
            <Badge tone="muted">{finding.category}</Badge>
            <ReadByAgents recordId={finding.id} onNavigate={onNavigate} />
          </>
        }
        description={
          <>
            <span>
              first seen <RelativeTime timestamp={finding.firstSeen} />
            </span>
            <span className="detail-meta__dot" aria-hidden="true">
              ·
            </span>
            <span>
              last seen <RelativeTime timestamp={finding.lastSeen} />
            </span>
            <span className="detail-meta__dot" aria-hidden="true">
              ·
            </span>
            <span>{finding.route ?? 'no route'}</span>
            <span className="detail-meta__dot" aria-hidden="true">
              ·
            </span>
            <span>{finding.method ?? 'no method'}</span>
            <span className="detail-meta__dot" aria-hidden="true">
              ·
            </span>
            <span className="mono" title={finding.fingerprint}>
              {shortId(finding.fingerprint)}
            </span>
          </>
        }
        actions={
          <>
            <CopyButton value={finding.id} label="Copy finding id" primary />
            <CopyButton
              value={buildEvidencePrompt(
                { kind: 'diagnostic', id: finding.id },
                { traceId: trace?.traceId },
              )}
              label="Copy evidence prompt"
            />
            <CopyButton
              value={buildCaseCommand({ kind: 'diagnostic', id: finding.id })}
              label="Copy case command"
            />
            {trace && (
              <button
                type="button"
                className="button button--secondary"
                onClick={() => onNavigate(`/traces/${trace.traceId}`)}
              >
                <Icon name="traces" size={15} />
                Open trace
              </button>
            )}
            <RefreshButton onClick={state.reload} loading={state.loading} />
          </>
        }
      />

      <StatStrip five>
        <StatCard
          label="Severity"
          value={<span style={{ textTransform: 'capitalize' }}>{finding.severity}</span>}
          hint="not a root-cause verdict"
          tone={finding.severity === 'error' ? 'bad' : finding.severity === 'warning' ? 'warn' : 'default'}
        />
        <StatCard
          label="Status"
          value={<span style={{ textTransform: 'capitalize' }}>{finding.status}</span>}
          hint="derived from the current sample"
          tone={finding.status === 'observed' ? 'good' : 'warn'}
        />
        <StatCard
          label="Traces"
          value={formatNumber(affectedTraceCount)}
          hint="distinct traces matched"
        />
        <StatCard
          label="Evidence"
          value={formatNumber(evidenceCount)}
          hint={`${plural(finding.evidence.spans.length, 'span')} · ${plural(finding.evidence.queries.length, 'query', 'queries')} · ${plural(finding.evidence.errors.length, 'error')}`}
        />
        <StatCard
          label="Rule version"
          value={`v${finding.ruleVersion}`}
          hint="deterministic rule set"
        />
      </StatStrip>

      <Notice tone="warn" icon="shield" title="This is evidence, not a confirmed root cause">
        {finding.summary} Verify the finding against the calling code and a fresh
        trace before changing anything. The status <strong>{finding.status}</strong>{' '}
        describes the evidence in this sample, not a probability.
      </Notice>

      {finding.action ? (
        <Card title="Next look" footer={<span>Open the evidence, then verify before changing code.</span>}>
          <ListRow
            primary={finding.action.summary}
            secondary={
              <span className="mono muted">
                {finding.action.method && finding.action.route
                  ? `${finding.action.method} ${finding.action.route}`
                  : finding.action.route ?? finding.action.suggestedView}
                {finding.action.count !== null
                  ? ` · ${finding.action.count} occurrences`
                  : ''}
                {finding.action.totalMs !== null
                  ? ` · ~${formatDuration(finding.action.totalMs)} total`
                  : ''}
              </span>
            }
            onClick={() => onNavigate(actionHref(finding.action, finding.id))}
          />
        </Card>
      ) : null}

      <div className="layout">
        <div className="layout__main">
          <WhatEvidenceShowsCard
            detail={finding.detail}
            category={finding.category}
            measurements={finding.evidence.measurements}
          />

          {finding.evidence.spans.length > 0 && (
            <SpanEvidenceCard
              spans={finding.evidence.spans}
              trace={trace}
              onNavigate={onNavigate}
            />
          )}

          {finding.evidence.queries.length > 0 && (
            <QueryEvidenceCard
              queries={finding.evidence.queries}
              onNavigate={onNavigate}
            />
          )}

          {finding.evidence.contributors.length > 0 && (
            <ContributorsCard
              contributors={finding.evidence.contributors}
              onNavigate={onNavigate}
            />
          )}

          {finding.evidence.traces.length > 0 && (
            <TraceOccurrencesCard
              occurrences={finding.evidence.traces}
              onNavigate={onNavigate}
            />
          )}

          {finding.evidence.errors.length > 0 && (
            <ErrorEvidenceCard
              errors={finding.evidence.errors}
              onNavigate={onNavigate}
            />
          )}

          <RelatedTraceCard trace={trace} onNavigate={onNavigate} />

          <VerificationCard steps={finding.verification} />
        </div>

        <DetailRail
          finding={finding}
          affectedTraceCount={affectedTraceCount}
          evidenceCount={evidenceCount}
          onNavigate={onNavigate}
        />
      </div>
    </>
  )
}
