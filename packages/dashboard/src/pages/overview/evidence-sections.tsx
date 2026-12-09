import type { ReactElement } from 'react'
import type {
  CoverageReport,
  CoverageStatus,
  DiagnosticOverview,
  DiagnosticSeverity,
  ErrorGroup,
} from '@stacknext/core'
import {
  Card,
  EmptyState,
  ErrorState,
  InfoHint,
  ListRow,
  Loading,
  SegmentBar,
  StatusIcon,
  type Segment,
} from '../../components/ui'
import { Icon } from '../../components/Icon'
import { formatDateTime, formatNumber, formatRelative } from '../../format'
import { SEVERITY_STATUS, type FindingGroup } from './overview-data'
import { CoverageGrid } from './CoverageGrid'
import { ViewAll, redactedMessage } from './primitives'

interface FindingsCardProps {
  diagnosticOverview: DiagnosticOverview | undefined
  findingGroups: FindingGroup[]
  visibleFindingGroups: FindingGroup[]
  severitySegments: Segment[]
  activeSeverityFilter: DiagnosticSeverity | null
  onSeverityFilter: (key: DiagnosticSeverity | null) => void
  expandedFinding: string | null
  onExpandedChange: (key: string | null) => void
  onNavigate: (path: string) => void
  overviewError: string | null | undefined
  onRetry: () => void
}

export function FindingsCard({
  diagnosticOverview,
  findingGroups,
  visibleFindingGroups,
  severitySegments,
  activeSeverityFilter,
  onSeverityFilter,
  expandedFinding,
  onExpandedChange,
  onNavigate,
  overviewError,
  onRetry,
}: FindingsCardProps): ReactElement {
  return (
<div className="overview__half">
    <Card
      title="Diagnostic findings"
      subtitle={
        diagnosticOverview
          ? `${formatNumber(diagnosticOverview.counts.total)} findings · ${findingGroups.length} group${findingGroups.length === 1 ? '' : 's'} shown · rule set v${diagnosticOverview.ruleSetVersion}`
          : 'No diagnostic report in this sample'
      }
      actions={<ViewAll onClick={() => onNavigate('/diagnostics')} />}
      footer={
        diagnosticOverview ? (
          <>
            <span>Deterministic evidence — not confirmed root causes.</span>
            <span className="nowrap">
              {diagnosticOverview.counts.total === 0
                ? 'No findings in sample'
                : `Showing top ${Math.min(5, diagnosticOverview.topFindings.length)} of ${formatNumber(diagnosticOverview.counts.total)}`}
            </span>
          </>
        ) : undefined
      }
      className="overview__list-card"
    >
      {overviewError ? (
        <ErrorState
          compact
          message={overviewError}
          onRetry={onRetry}
        />
      ) : !diagnosticOverview ? (
        <EmptyState
          compact
          icon="shield"
          title="No diagnostic overview"
          description="The collector did not include a diagnostic report for this sample."
        />
      ) : diagnosticOverview.counts.total === 0 ? (
        <EmptyState
          compact
          icon="shield"
          title="No diagnostic findings"
          description="No configured rule crossed its threshold in this sample. This is not proof that the app has no problems."
        />
      ) : (
        <>
          <SegmentBar
            segments={severitySegments}
            activeKey={activeSeverityFilter}
            onSelect={(key) =>
              onSeverityFilter(key as DiagnosticSeverity | null)
            }
            label="Filter diagnostic findings by severity"
          />
          {visibleFindingGroups.length === 0 ? (
            <EmptyState
              compact
              icon="search"
              title="No findings match this severity"
              description="The overview previews the top findings; open Diagnostics for the full sample."
              action={
                activeSeverityFilter ? (
                  <button
                    type="button"
                    className="button button--secondary button--small"
                    onClick={() => onSeverityFilter(null)}
                  >
                    Clear severity filter
                  </button>
                ) : undefined
              }
            />
          ) : (
            <ul className="overview-list finding-list">
              {visibleFindingGroups.map((group) => {
                const expanded = expandedFinding === group.key
                const canExpand = group.count > 1
                return (
                  <li key={group.key}>
                    <ListRow
                      leading={
                        <StatusIcon
                          status={SEVERITY_STATUS[group.severity]}
                          label={`${group.severity} severity`}
                        />
                      }
                      primary={group.title}
                      secondary={
                        <>
                          <span className="mono muted">
                            {group.route ?? 'no route'}
                          </span>{' '}
                          · {formatRelative(group.lastSeen)}
                        </>
                      }
                      meta={
                        <span className="finding-meta">
                          <span className="finding-meta__count">
                            ×{formatNumber(group.count)}
                          </span>
                        </span>
                      }
                      reserveChevron
                      chevron={
                        canExpand ? (
                          <Icon
                            name={expanded ? 'chevron-down' : 'chevron-right'}
                            size={14}
                            className="finding-meta__chevron"
                          />
                        ) : undefined
                      }
                      onClick={() => {
                        if (!canExpand) {
                          onNavigate(`/diagnostics/${group.findings[0]?.id}`)
                          return
                        }
                        onExpandedChange(expanded ? null : group.key)
                      }}
                      expanded={canExpand ? expanded : undefined}
                      title={`${group.title} — ${group.route ?? 'no route'} · first seen ${formatDateTime(group.firstSeen)} · last seen ${formatDateTime(group.lastSeen)}`}
                      ariaLabel={`${group.title}, ${group.route ?? 'no route'}, ${formatNumber(group.count)} finding${group.count === 1 ? '' : 's'}, ${group.severity} severity. ${canExpand ? (expanded ? 'Collapse occurrences.' : 'Expand occurrences.') : 'Open finding.'}`}
                    />
                    {expanded && (
                      <ul className="finding-occurrences">
                        {group.findings.map((finding) => (
                          <li key={finding.id}>
                            <button
                              type="button"
                              className="finding-occurrence"
                              onClick={() =>
                                onNavigate(`/diagnostics/${finding.id}`)
                              }
                              title={formatDateTime(finding.lastSeen)}
                            >
                              <span className="mono">{finding.id}</span>
                              <span>{formatRelative(finding.lastSeen)}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </Card>
  </div>
  )
}

interface ErrorsCardProps {
  errorGroups: ErrorGroup[]
  visibleErrorGroups: ErrorGroup[]
  errorTotal: number
  errorError: string | null | undefined
  hasData: boolean
  showFooter: boolean
  onNavigate: (path: string) => void
  onRetry: () => void
}

export function ErrorsCard({
  errorGroups,
  visibleErrorGroups,
  errorTotal,
  errorError,
  hasData,
  showFooter,
  onNavigate,
  onRetry,
}: ErrorsCardProps): ReactElement {
  return (
<div className="overview__half">
    <Card
      title="Recent errors"
      subtitle={`${formatNumber(errorTotal)} occurrence${errorTotal === 1 ? '' : 's'} · grouped by fingerprint`}
      actions={<ViewAll onClick={() => onNavigate('/errors')} />}
      footer={
        showFooter ? (
          <>
            <span>From the Next.js onRequestError hook.</span>
            <span className="nowrap">
              {errorGroups.length > visibleErrorGroups.length
                ? `Showing ${formatNumber(visibleErrorGroups.length)} of ${formatNumber(errorGroups.length)} groups`
                : `${formatNumber(errorGroups.length)} group${errorGroups.length === 1 ? '' : 's'}`}{' '}
              · {formatNumber(errorTotal)} occurrence
              {errorTotal === 1 ? '' : 's'}
            </span>
          </>
        ) : undefined
      }
      className="overview__list-card"
    >
      {errorError ? (
        <ErrorState
          compact
          message={errorError}
          onRetry={onRetry}
        />
      ) : !hasData ? (
        <Loading rows={3} label="Loading recent errors" />
      ) : errorGroups.length === 0 ? (
        <EmptyState
          compact
          icon="shield"
          title="No errors captured"
          description="Server errors reported through Next.js onRequestError appear here."
        />
      ) : (
        <ul className="overview-list error-list-overview">
          {visibleErrorGroups.map((group) => (
            <li key={group.fingerprint}>
              <ListRow
                leading={<StatusIcon status="error" label="Error" />}
                primary={
                  <span className="error-primary">
                    <span className="error-primary__name">{group.name}</span>
                    <span className="error-primary__message mono">
                      {redactedMessage(group.message)}
                    </span>
                  </span>
                }
                secondary={
                  <>
                    <span className="mono muted">
                      {group.route ?? 'unknown route'}
                    </span>
                    {' · '}
                    {formatRelative(group.lastSeen)}
                  </>
                }
                meta={
                  <span className="error-meta">
                    <span className="error-meta__count">
                      ×{formatNumber(group.count)}
                    </span>
                  </span>
                }
                reserveChevron
                onClick={() => onNavigate(`/errors/${group.latestErrorId}`)}
                title={`${group.name}: ${group.message} — first seen ${formatDateTime(group.firstSeen)}, last seen ${formatDateTime(group.lastSeen)}`}
                ariaLabel={`${group.name}: ${group.message}, ${group.route ?? 'unknown route'}, ${formatNumber(group.count)} occurrence${group.count === 1 ? '' : 's'}, last seen ${formatRelative(group.lastSeen)}. Open error.`}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  </div>
  )
}

interface CoverageCardSectionProps {
  coverage: CoverageReport | null
  coverageFacts: Array<{ label: string; value: string }>
  coverageSegments: Segment[]
  activeCoverageFilter: CoverageStatus | null
  onSelectCoverage: (key: CoverageStatus | null) => void
  onClearCoverageFilter: () => void
  onShowUnsupported: () => void
  onToggleUnsupported: () => void
  showUnsupported: boolean
  visibleCoverage: CoverageReport['items']
  coverageColumns: CoverageReport['items'][]
  maxCoverageVolume: number
  unsupportedCount: number
  coverageError: string | null | undefined
  hasCoverageItems: boolean
  onRetry: () => void
}

export function CoverageCardSection({
  coverage,
  coverageFacts,
  coverageSegments,
  activeCoverageFilter,
  onSelectCoverage,
  onClearCoverageFilter,
  onShowUnsupported,
  onToggleUnsupported,
  showUnsupported,
  visibleCoverage,
  coverageColumns,
  maxCoverageVolume,
  unsupportedCount,
  coverageError,
  hasCoverageItems,
  onRetry,
}: CoverageCardSectionProps): ReactElement {
  return (
<div className="overview__full">
  <Card
    title="Instrumentation coverage"
    subtitle={
      coverage ? 'Current retention window' : 'Waiting for coverage evidence'
    }
    className="overview__coverage-card"
    footer={
      coverage ? (
        <>
          <span>
            Evidence from the current retention window, not a score. Empty samples
            don't prove a feature is broken.{' '}
            <InfoHint label="Run stacknext coverage for limitations">
              Run stacknext coverage for limitations.
            </InfoHint>
          </span>
          <span className="nowrap">
            {formatNumber(coverage.sample.requests)} requests ·{' '}
            {formatNumber(coverage.sample.spans)} spans
            {coverage.sample.firstEventTime !== null && (
              <> · sample start {formatDateTime(coverage.sample.firstEventTime)}</>
            )}
          </span>
        </>
      ) : undefined
    }
  >
    {coverageError ? (
      <ErrorState
        compact
        message={coverageError}
        onRetry={onRetry}
      />
    ) : !hasCoverageItems ? (
      <EmptyState
        compact
        icon="server"
        title="No coverage evidence yet"
        description="Coverage appears when the collector has spans or connection state to read."
      />
    ) : (
      <>
        {coverageFacts.length > 0 && (
          <dl className="coverage-facts" aria-label="Coverage environment">
            {coverageFacts.map((fact) => (
              <div className="coverage-fact" key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <SegmentBar
          segments={coverageSegments}
          activeKey={activeCoverageFilter}
          onSelect={(key) => onSelectCoverage(key as CoverageStatus | null)}
          label="Filter instrumentation coverage by status"
        />
        {visibleCoverage.length === 0 ? (
          <EmptyState
            compact
            icon="search"
            title={
              activeCoverageFilter
                ? 'No coverage rows match this status'
                : 'No supported coverage rows'
            }
            description={
              activeCoverageFilter
                ? `No item currently has the ${activeCoverageFilter} status in this sample.`
                : 'Every item in this sample is unsupported by the current runtime.'
            }
            action={
              activeCoverageFilter ? (
                <button
                  type="button"
                  className="button button--secondary button--small"
                  onClick={onClearCoverageFilter}
                >
                  Clear status filter
                </button>
              ) : unsupportedCount > 0 ? (
                <button
                  type="button"
                  className="button button--secondary button--small"
                  onClick={onShowUnsupported}
                >
                  Show unsupported by runtime
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="coverage-split">
            <CoverageGrid
              items={coverageColumns[0] ?? []}
              maxVolume={maxCoverageVolume}
            />
            {(coverageColumns[1]?.length ?? 0) > 0 && (
              <CoverageGrid
                items={coverageColumns[1] ?? []}
                maxVolume={maxCoverageVolume}
                continuation
              />
            )}
          </div>
        )}
        {!activeCoverageFilter && unsupportedCount > 0 && (
          <button
            type="button"
            className="unsupported-toggle coverage-unsupported"
            onClick={onToggleUnsupported}
            aria-expanded={showUnsupported}
          >
            <Icon
              name={showUnsupported ? 'chevron-down' : 'chevron-right'}
              size={14}
            />
            {showUnsupported ? 'Hide' : 'Show'} {unsupportedCount} unsupported by
            runtime
          </button>
        )}
      </>
    )}
  </Card>
</div>
  )
}
