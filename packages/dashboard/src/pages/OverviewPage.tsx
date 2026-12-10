import { useEffect, useMemo, useState } from 'react'
import type {
  AgentsResponse,
  CoverageStatus,
  DiagnosticOverview,
  DiagnosticSeverity,
} from '@stacknext/core'
import { api } from '../api'
import { useAsync } from '../hooks'
import {
  Banner,
  Badge,
  CopyButton,
  IconButton,
  PageHeader,
  StatusIcon,
  type Segment,
} from '../components/ui'
import { latencyStats } from '../components/LatencyChart'
import {
  errorRateParts,
  formatDuration,
  formatDurationParts,
  formatNumber,
  formatRelative,
} from '../format'
import {
  COVERAGE_RANK,
  COVERAGE_SEGMENTS,
  SEVERITY_TONE,
  groupFindings,
  groupSlowestRequests,
  loadOverviewData,
  pathFor,
  useWideCoverage,
  type OverviewData,
} from './overview/overview-data'
import { BriefCard } from './overview/BriefCard'
import { OverviewSkeleton } from './overview/OverviewSkeleton'
import { LatencyCard, OverviewKpis, SlowestCard } from './overview/request-sections'
import {
  CoverageCardSection,
  ErrorsCard,
  FindingsCard,
} from './overview/evidence-sections'

export function OverviewPage({
  refreshKey,
  onNavigate,
  liveStatus = 'live',
  paused = false,
  pendingLive = 0,
  onTogglePause,
}: {
  refreshKey: number
  onNavigate: (path: string) => void
  liveStatus?: 'connecting' | 'live' | 'reconnecting'
  paused?: boolean
  pendingLive?: number
  onTogglePause?: () => void
}): React.ReactElement {
  const state = useAsync<OverviewData>(
    loadOverviewData,
    'overview',
    refreshKey,
    15_000,
    !paused,
  )
  const reload = state.reload
  const agentState = useAsync<AgentsResponse>(
    (signal) => api.agents(signal),
    'overview-agents',
    0,
    30_000,
  )

  const [coverageFilter, setCoverageFilter] = useState<CoverageStatus | null>(null)
  const [showUnsupported, setShowUnsupported] = useState(false)
  const [severityFilter, setSeverityFilter] = useState<DiagnosticSeverity | null>(null)
  const [expandedFinding, setExpandedFinding] = useState<string | null>(null)
  const wideCoverage = useWideCoverage()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 'r'
      ) {
        return
      }
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement)
      ) {
        return
      }
      event.preventDefault()
      reload()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [reload])

  const data = state.data
  const overview = data?.overview ?? null
  const coverage = data?.coverage ?? null
  const health = overview?.health ?? null
  const summary = overview?.summary ?? null
  const diagnosticOverview: DiagnosticOverview | undefined =
    overview?.diagnosticOverview
  const thresholdMs = health?.config.slowRequestMs ?? null
  const requests = data?.requests
  const recentRequests = useMemo(() => requests?.items ?? [], [requests])
  const connectedInstance = health?.connections.find((connection) => connection.connected)
  const projectName = health?.projectName ?? coverage?.projectName ?? 'StackNext'
  const isDemoSample = projectName === 'StackNext demo'
  const connected = health?.connected ?? coverage?.sample.connected ?? false

  const coverageItems = useMemo(() => coverage?.items ?? [], [coverage])
  const coverageCounts = useMemo(() => {
    const counts: Record<CoverageStatus, number> = {
      observed: 0,
      active: 0,
      configured: 0,
      'not-observed': 0,
      unsupported: 0,
      unknown: 0,
    }
    for (const item of coverageItems) counts[item.status] += 1
    return counts
  }, [coverageItems])

  const coverageSegments: Segment[] = useMemo(
    () =>
      COVERAGE_SEGMENTS.map(({ status, tone }) => ({
        key: status,
        label: status,
        count: coverageCounts[status],
        tone,
      })),
    [coverageCounts],
  )

  const activeCoverageFilter =
    coverageFilter !== null && coverageCounts[coverageFilter] > 0
      ? coverageFilter
      : null

  const onSelectCoverage = (key: CoverageStatus | null): void => {
    setCoverageFilter(key)
    if (key === 'unsupported') setShowUnsupported(true)
  }

  const visibleCoverage = useMemo(() => {
    const sorted = [...coverageItems].sort(
      (a, b) => COVERAGE_RANK[a.status] - COVERAGE_RANK[b.status],
    )
    if (activeCoverageFilter) {
      return sorted.filter((item) => item.status === activeCoverageFilter)
    }
    return sorted.filter((item) => showUnsupported || item.status !== 'unsupported')
  }, [activeCoverageFilter, coverageItems, showUnsupported])

  const coverageColumns = useMemo(() => {
    if (!wideCoverage) return [visibleCoverage]
    const split = Math.ceil(visibleCoverage.length / 2)
    return [visibleCoverage.slice(0, split), visibleCoverage.slice(split)]
  }, [visibleCoverage, wideCoverage])

  const maxCoverageVolume = useMemo(
    () => Math.max(1, ...coverageItems.map((item) => item.evidence.count)),
    [coverageItems],
  )
  const unsupportedCount = coverageCounts.unsupported

  const findingGroups = useMemo(
    () => groupFindings(diagnosticOverview?.topFindings ?? []),
    [diagnosticOverview],
  )

  const severityCounts = useMemo(() => {
    const counts: Record<DiagnosticSeverity, number> = {
      error: 0,
      warning: 0,
      info: 0,
    }
    for (const group of findingGroups) counts[group.severity] += 1
    return counts
  }, [findingGroups])

  const activeSeverityFilter =
    severityFilter !== null && severityCounts[severityFilter] > 0
      ? severityFilter
      : null
  const visibleFindingGroups = activeSeverityFilter
    ? findingGroups.filter((group) => group.severity === activeSeverityFilter)
    : findingGroups

  const severitySegments: Segment[] = (
    ['error', 'warning', 'info'] as DiagnosticSeverity[]
  )
    .map((severity) => ({
      key: severity,
      label: severity,
      count: severityCounts[severity],
      tone: SEVERITY_TONE[severity],
    }))
    .filter((segment) => segment.count > 0)

  const errorGroups = useMemo(() => data?.errorGroups ?? [], [data?.errorGroups])
  const errorTotal = data?.errorTotal ?? summary?.errorCount ?? 0
  const visibleErrorGroups = errorGroups.slice(0, 5)

  const slowestGroups = useMemo(
    () => groupSlowestRequests(recentRequests),
    [recentRequests],
  )

  const {
    slowestAboveThreshold,
    maxSlowest,
    requestSpark,
    errorSpark,
    slowSpark,
    sparkLabels,
    errorSparkLabels,
    slowSparkLabels,
    latency,
  } = useMemo(() => {
    const recentForSpark = [...recentRequests]
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(-24)
    return {
      slowestAboveThreshold: slowestGroups.filter(
        (group) => thresholdMs !== null && group.maxDuration > thresholdMs,
      ).length,
      maxSlowest: Math.max(
        1,
        ...slowestGroups.map((group) => group.maxDuration),
      ),
      requestSpark: recentForSpark.map((request) => request.durationMs ?? 0),
      errorSpark: recentForSpark.map((request) => (request.failed ? 1 : 0)),
      slowSpark: recentForSpark.map((request) => (request.slow ? 1 : 0)),
      sparkLabels: recentForSpark.map(
        (request) =>
          `${request.method ?? 'Request'} ${pathFor(request)} — ${formatDuration(request.durationMs)}`,
      ),
      errorSparkLabels: recentForSpark.map(
        (request) =>
          `${request.method ?? 'Request'} ${pathFor(request)} — ${request.failed ? 'error' : 'ok'}`,
      ),
      slowSparkLabels: recentForSpark.map(
        (request) =>
          `${request.method ?? 'Request'} ${pathFor(request)} — ${request.slow ? 'slow' : (thresholdMs === null ? 'not flagged slow' : `under ${formatDuration(thresholdMs)}`)}`,
      ),
      latency: latencyStats(recentRequests, thresholdMs),
    }
  }, [recentRequests, slowestGroups, thresholdMs])

  if (state.loading && !state.data) {
    return (
      <div className="overview-page">
        <PageHeader title="Overview" description="Loading local telemetry…" />
        <OverviewSkeleton />
      </div>
    )
  }

  const lastUpdate = health?.time ?? coverage?.generatedAt
  const stale = liveStatus === 'reconnecting'
  const liveLine = stale ? (
    <span className="overview-live-line">
      <StatusIcon status="warning" size={13} label="Live feed disconnected" />
      Showing the last sample from {formatRelative(lastUpdate)}
    </span>
  ) : connected ? (
    <span className="overview-live-line">
      <span className="overview-live-dot" aria-hidden="true" />
      Live · {connectedInstance?.serviceName ?? projectName} · updated{' '}
      {formatRelative(lastUpdate)}
    </span>
  ) : (
    'Collector is running, waiting for instrumentation heartbeats.'
  )

  const coverageFacts: Array<{ label: string; value: string }> = []
  if (connectedInstance?.nextVersion) {
    coverageFacts.push({ label: 'Next.js', value: connectedInstance.nextVersion })
  }
  if (connectedInstance?.sdkVersion) {
    coverageFacts.push({ label: 'SDK', value: connectedInstance.sdkVersion })
  }
  if (connectedInstance?.diagnostics) {
    coverageFacts.push({
      label: 'Spans exported',
      value: formatNumber(connectedInstance.diagnostics.exportedSpans),
    })
    coverageFacts.push({
      label: 'Last export',
      value: formatRelative(connectedInstance.diagnostics.timestamp),
    })
  }
  if (health) {
    coverageFacts.push({
      label: 'Collector uptime',
      value: formatDuration(health.uptimeMs),
    })
  }
  if (coverageFacts.length === 0 && coverage) {
    coverageFacts.push({
      label: 'Collector',
      value: `v${coverage.collectorVersion}`,
    })
  }

  const p95Parts = formatDurationParts(summary?.p95DurationMs)
  const errorRatePartsValue = errorRateParts(
    summary?.failedRequests ?? 0,
    summary?.totalRequests ?? 0,
  )
  const latencyFooterCaption =
    recentRequests.length === 0
      ? 'No requests in the current sample.'
      : latency.allUnderThreshold
        ? `All under ${formatDuration(thresholdMs)}.`
        : 'Axis rounded up from the slowest.'
  const p95AboveThreshold =
    thresholdMs !== null &&
    summary?.p95DurationMs !== null &&
    summary?.p95DurationMs !== undefined &&
    summary.p95DurationMs > thresholdMs
  const hasFailedRequests = (summary?.failedRequests ?? 0) > 0
  const hasSlowRequests = (summary?.slowRequests ?? 0) > 0

  return (
    <div className="overview-page">
      <PageHeader
        title="Overview"
        description={liveLine}
        actions={
          <div className="overview-actions">
            {isDemoSample && <Badge tone="accent">Sample data</Badge>}
            {(agentState.data?.sessions.length ?? 0) > 0 && (
              <button
                type="button"
                className="agent-stat-button"
                onClick={() => onNavigate('/agents')}
                title="Open the local agent activity page"
              >
                <Badge tone="accent">
                  {agentState.data?.sessions.length} agent
                  {(agentState.data?.sessions.length ?? 0) === 1 ? '' : 's'} active
                </Badge>
              </button>
            )}
            {paused && pendingLive > 0 && (
              <button
                type="button"
                className="live-pending"
                onClick={onTogglePause}
                aria-label={`Resume live updates. ${pendingLive} new events.`}
              >
                {pendingLive} new
              </button>
            )}
            {onTogglePause && (
              <IconButton
                icon={paused ? 'play' : 'pause'}
                label={paused ? 'Resume live updates' : 'Pause live updates'}
                pressed={paused}
                onClick={onTogglePause}
              />
            )}
            <IconButton
              icon="refresh"
              label="Refresh (R)"
              busy={state.loading}
              onClick={state.reload}
            />
          </div>
        }
      />

      {summary && summary.totalRequests === 0 ? (
        <Banner tone="accent" icon="requests" title="Waiting for the first request">
          No HTTP requests are captured in this sample. Make a request to
          your app, then return here — or run <code>npx stacknext demo</code> to
          explore a bounded, synthetic sample first. The first request to a route
          can look slow because Next.js compiles it; request the route again
          before comparing timings. If nothing appears, run{' '}
          <code>npx stacknext doctor</code>.
          <div className="overview-empty-demo">
            <CopyButton value="npx stacknext demo" label="Copy demo command" />
          </div>
        </Banner>
      ) : null}

      <div className="overview">
                <OverviewKpis
          summary={summary}
          overviewError={data?.errors.overview}
          onRetry={state.reload}
          onNavigate={onNavigate}
          requestSpark={requestSpark}
          sparkLabels={sparkLabels}
          errorSpark={errorSpark}
          errorSparkLabels={errorSparkLabels}
          slowSpark={slowSpark}
          slowSparkLabels={slowSparkLabels}
          errorRatePartsValue={errorRatePartsValue}
          p95Parts={p95Parts}
          p95AboveThreshold={p95AboveThreshold}
          hasFailedRequests={hasFailedRequests}
          hasSlowRequests={hasSlowRequests}
          thresholdMs={thresholdMs}
        />

        {diagnosticOverview?.brief ? (
          <BriefCard brief={diagnosticOverview.brief} onNavigate={onNavigate} />
        ) : null}

        <div className="overview__row">
                    <LatencyCard
            thresholdMs={thresholdMs}
            latencyFooterCaption={latencyFooterCaption}
            latency={latency}
            requestsError={data?.errors.requests}
            recentRequests={recentRequests}
            onNavigate={onNavigate}
            onRetry={state.reload}
          />

                    <SlowestCard
            slowestGroups={slowestGroups}
            slowestAboveThreshold={slowestAboveThreshold}
            maxSlowest={maxSlowest}
            thresholdMs={thresholdMs}
            requestsError={data?.errors.requests}
            hasRecentRequests={recentRequests.length > 0}
            onNavigate={onNavigate}
            onRetry={state.reload}
          />
        </div>

        <div className="overview__row">
                    <FindingsCard
            diagnosticOverview={diagnosticOverview}
            findingGroups={findingGroups}
            visibleFindingGroups={visibleFindingGroups}
            severitySegments={severitySegments}
            activeSeverityFilter={activeSeverityFilter}
            onSeverityFilter={setSeverityFilter}
            expandedFinding={expandedFinding}
            onExpandedChange={setExpandedFinding}
            onNavigate={onNavigate}
            overviewError={data?.errors.overview}
            onRetry={state.reload}
          />

                    <ErrorsCard
            errorGroups={errorGroups}
            visibleErrorGroups={visibleErrorGroups}
            errorTotal={errorTotal}
            errorError={data?.errorError}
            hasData={data !== null}
            showFooter={data?.errorGroups != null}
            onNavigate={onNavigate}
            onRetry={state.reload}
          />
        </div>

                <CoverageCardSection
          coverage={coverage}
          coverageFacts={coverageFacts}
          coverageSegments={coverageSegments}
          activeCoverageFilter={activeCoverageFilter}
          onSelectCoverage={onSelectCoverage}
          onClearCoverageFilter={() => setCoverageFilter(null)}
          onShowUnsupported={() => setShowUnsupported(true)}
          onToggleUnsupported={() => setShowUnsupported((value) => !value)}
          showUnsupported={showUnsupported}
          visibleCoverage={visibleCoverage}
          coverageColumns={coverageColumns}
          maxCoverageVolume={maxCoverageVolume}
          unsupportedCount={unsupportedCount}
          coverageError={data?.coverageError}
          hasCoverageItems={coverageItems.length > 0}
          onRetry={state.reload}
        />
      </div>
    </div>
  )
}
