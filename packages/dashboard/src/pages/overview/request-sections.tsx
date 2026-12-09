import type { ReactElement } from 'react'
import type {
  StoreSummary,
} from '@stacknext/core'
import {
  Card,
  EmptyState,
  ErrorState,
  KpiTile,
  ListRow,
  MethodBadge,
  StatusCodeBadge,
} from '../../components/ui'
import { LatencyChart, LatencyLegend, latencyStats } from '../../components/LatencyChart'
import {
  errorRate,
  errorRateParts,
  formatDateTime,
  formatDuration,
  formatDurationParts,
  formatNumber,
  formatRelative,
} from '../../format'
import type { SlowestGroup } from './overview-data'
import { ViewAll } from './primitives'

interface OverviewKpisProps {
  summary: StoreSummary | null
  overviewError: string | null | undefined
  onRetry: () => void
  onNavigate: (path: string) => void
  requestSpark: number[]
  sparkLabels: string[]
  errorSpark: number[]
  errorSparkLabels: string[]
  slowSpark: number[]
  slowSparkLabels: string[]
  errorRatePartsValue: ReturnType<typeof errorRateParts>
  p95Parts: ReturnType<typeof formatDurationParts>
  p95AboveThreshold: boolean
  hasFailedRequests: boolean
  hasSlowRequests: boolean
  thresholdMs: number | null
}

export function OverviewKpis({
  summary,
  overviewError,
  onRetry,
  onNavigate,
  requestSpark,
  sparkLabels,
  errorSpark,
  errorSparkLabels,
  slowSpark,
  slowSparkLabels,
  errorRatePartsValue,
  p95Parts,
  p95AboveThreshold,
  hasFailedRequests,
  hasSlowRequests,
  thresholdMs,
}: OverviewKpisProps): ReactElement {
  return (
    <>
{summary ? (
  <div className="overview__kpis">
    <KpiTile
      label="Requests"
      value={formatNumber(summary.totalRequests)}
      context={`${formatNumber(summary.spanCount)} spans captured`}
      sparkline={requestSpark}
      sparklineTone="accent"
      sparklineLabels={sparkLabels}
      onClick={() => onNavigate('/traces?view=requests')}
      ariaLabel={`Requests: ${formatNumber(summary.totalRequests)}. ${formatNumber(summary.spanCount)} spans captured. Open requests.`}
    />
    <KpiTile
      label="Error rate"
      value={errorRatePartsValue.value}
      unit={errorRatePartsValue.unit}
      context={`${formatNumber(summary.failedRequests)} of ${formatNumber(summary.totalRequests)} requests failed`}
      sparkline={errorSpark}
      sparklineTone="danger"
      sparklineLabels={errorSparkLabels}
      status={
        hasFailedRequests
          ? {
              kind: 'error',
              label: 'Threshold: any failed request',
            }
          : undefined
      }
      onClick={() => onNavigate('/errors')}
      ariaLabel={`Error rate: ${errorRate(summary.failedRequests, summary.totalRequests)}. ${formatNumber(summary.failedRequests)} of ${formatNumber(summary.totalRequests)} requests failed. Open errors.`}
    />
    <KpiTile
      label="p95 latency"
      value={p95Parts.value}
      unit={p95Parts.unit}
      context={`avg ${formatDuration(summary.avgDurationMs)}`}
      sparkline={requestSpark}
      sparklineTone="accent"
      sparklineLabels={sparkLabels}
      status={
        p95AboveThreshold
          ? {
              kind: 'warning',
              label: `p95 is above the ${formatDuration(thresholdMs)} slow-request threshold`,
            }
          : undefined
      }
      onClick={() => onNavigate('/traces?view=requests&sort=slowest')}
      ariaLabel={`p95 latency: ${formatDuration(summary.p95DurationMs)}. Average ${formatDuration(summary.avgDurationMs)}. Open slowest requests.`}
    />
    <KpiTile
      label="Slow requests"
      value={formatNumber(summary.slowRequests)}
      context={`of ${formatNumber(summary.totalRequests)} requests above ${formatDuration(thresholdMs)}`}
      sparkline={slowSpark}
      sparklineTone="warning"
      sparklineLabels={slowSparkLabels}
      status={
        hasSlowRequests
          ? {
              kind: 'warning',
              label: `Requests slower than ${formatDuration(thresholdMs)}`,
            }
          : undefined
      }
      onClick={() => onNavigate('/traces?view=requests&slow=1')}
      ariaLabel={`Slow requests: ${formatNumber(summary.slowRequests)} of ${formatNumber(summary.totalRequests)} above ${formatDuration(thresholdMs)}. Open slow requests.`}
    />
  </div>
) : (
  <div className="overview__kpis overview__kpis--error">
    <ErrorState
      message={overviewError ?? 'The overview summary could not be loaded.'}
      onRetry={onRetry}
    />
  </div>
)}
    </>
  )
}

interface LatencyCardProps {
  thresholdMs: number | null
  latencyFooterCaption: string
  latency: ReturnType<typeof latencyStats>
  requestsError: string | null | undefined
  recentRequests: Parameters<typeof LatencyChart>[0]['requests']
  onNavigate: (path: string) => void
  onRetry: () => void
}

export function LatencyCard({
  thresholdMs,
  latencyFooterCaption,
  latency,
  requestsError,
  recentRequests,
  onNavigate,
  onRetry,
}: LatencyCardProps): ReactElement {
  return (
<div className="overview__half">
    <Card
      title="Recent request latency"
      subtitle="Latest 24 requests · first visits include Next.js compile time"
      actions={<LatencyLegend thresholdMs={thresholdMs} />}
      footer={
        <>
          <span>{latencyFooterCaption}</span>
          <span className="nowrap tabular">
            {formatNumber(latency.errorCount)}{' '}
            {latency.errorCount === 1 ? 'error' : 'errors'} ·{' '}
            {formatNumber(latency.slowCount)} slow
          </span>
        </>
      }
      className="overview__chart-card"
    >
      {requestsError ? (
        <ErrorState
          compact
          message={requestsError}
          onRetry={onRetry}
        />
      ) : recentRequests.length === 0 ? (
        <EmptyState
          compact
          icon="requests"
          title="No recent requests"
          description="New requests appear here live once the app receives traffic."
        />
      ) : (
        <LatencyChart
          requests={recentRequests}
          thresholdMs={thresholdMs}
          onOpenRequest={(traceId) => onNavigate(`/traces/${traceId}`)}
        />
      )}
    </Card>
  </div>
  )
}

interface SlowestCardProps {
  slowestGroups: SlowestGroup[]
  slowestAboveThreshold: number
  maxSlowest: number
  thresholdMs: number | null
  requestsError: string | null | undefined
  hasRecentRequests: boolean
  onNavigate: (path: string) => void
  onRetry: () => void
}

export function SlowestCard({
  slowestGroups,
  slowestAboveThreshold,
  maxSlowest,
  thresholdMs,
  requestsError,
  hasRecentRequests,
  onNavigate,
  onRetry,
}: SlowestCardProps): ReactElement {
  return (
<div className="overview__half">
    <Card
      title="Slowest requests"
      subtitle="Top 5 routes · latest 24 requests"
      actions={<ViewAll onClick={() => onNavigate('/traces?view=requests&slow=1')} />}
      footer={
        hasRecentRequests ? (
          <>
            <span>Grouped by route</span>
            <span className="tabular">
              {thresholdMs === null ? 'Threshold unavailable' : `${formatNumber(slowestAboveThreshold)} of ${formatNumber(slowestGroups.length)} above ${formatDuration(thresholdMs)}`}
            </span>
          </>
        ) : undefined
      }
      className="overview__list-card"
    >
      {requestsError ? (
        <ErrorState
          compact
          message={requestsError}
          onRetry={onRetry}
        />
      ) : slowestGroups.length === 0 ? (
        <EmptyState
          compact
          icon="clock"
          title="No requests in this sample"
          description="Request durations appear here once the app receives traffic."
        />
      ) : (
        <ul className="overview-list slow-list">
          {slowestGroups.map((group) => (
            <li key={group.key}>
              <ListRow
                leading={<MethodBadge method={group.method} />}
                primary={<span className="route-text">{group.route}</span>}
                secondary={
                  <>
                    {group.count > 1
                      ? `×${formatNumber(group.count)} · `
                      : ''}
                    {group.errorCount > 0
                      ? `${formatNumber(group.errorCount)} failed · `
                      : ''}
                    {formatRelative(group.slowest.timestamp)}
                  </>
                }
                meta={
                  <span className="request-metrics">
                    <StatusCodeBadge
                      code={group.slowest.statusCode}
                      failed={group.slowest.failed}
                    />
                    <span className="request-metrics__duration">
                      {formatDuration(group.maxDuration)}
                    </span>
                    <span className="magnitude" aria-hidden="true">
                      <span
                        className="magnitude__fill"
                        style={{
                          width: `${Math.max(
                            4,
                            (group.maxDuration / maxSlowest) * 100,
                          )}%`,
                        }}
                      />
                    </span>
                  </span>
                }
                onClick={() => onNavigate(`/traces/${group.slowest.traceId}`)}
                title={`${group.method ?? '—'} ${group.route} — slowest at ${formatDateTime(group.slowest.timestamp)}`}
                ariaLabel={`${group.method ?? 'Request'} ${group.route}, ${group.count > 1 ? `${formatNumber(group.count)} slow occurrences, ` : ''}${group.errorCount > 0 ? `${formatNumber(group.errorCount)} failed, ` : ''}${formatDuration(group.maxDuration)}, status ${group.slowest.statusCode ?? 'unknown'}. Open request.`}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  </div>
  )
}
