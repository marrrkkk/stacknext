import type {
  ConnectionInfo,
  CoverageReport,
  DiagnosticReport,
  DiagnosticSnapshot,
  HealthResponse,
  OverviewResponse,
  StackNextExporterDiagnostics,
} from '@stacknext/core'
import { computeCoverage } from '@stacknext/core'
import { diagnosticOverview as buildDiagnosticOverview, generateDiagnosticReport } from '@stacknext/diagnostics'
import type { CollectorContext } from './context.js'

const CONNECTION_STALE_MS = 20_000
const CONNECTION_RETENTION_MS = 10 * 60 * 1_000

export function getConnections(ctx: CollectorContext, now: number): ConnectionInfo[] {
  const output: ConnectionInfo[] = []
  for (const [instanceId, record] of ctx.connections) {
    if (now - record.lastSeen > CONNECTION_RETENTION_MS) {
      ctx.connections.delete(instanceId)
      continue
    }
    output.push({
      ...record.info,
      connected: now - record.lastSeen <= CONNECTION_STALE_MS,
    })
  }
  return output.sort((a, b) => b.lastSeen - a.lastSeen)
}

export function getHealth(
ctx: CollectorContext,
now: number = Date.now(),
connectionList: ConnectionInfo[] = getConnections(ctx, now),
): HealthResponse {
  const summary = ctx.store.summary(ctx.options.config.slowRequestMs)
  const storeStats = ctx.store.getStats()
  const diagnostics = connectionList
    .map((connection) => connection.diagnostics)
    .filter((entry): entry is StackNextExporterDiagnostics => entry !== undefined)
  const lastError =
    diagnostics
      .map((entry) => entry.lastError)
      .filter((entry): entry is string => Boolean(entry))
      .sort()
      .at(-1) ?? null
  return {
    status: 'ok',
    name: 'stacknext',
    version: ctx.version,
    projectName: ctx.options.projectName,
    dashboardUrl: ctx.dashboardUrl,
    startedAt: ctx.startedAt,
    uptimeMs: now - ctx.startedAt,
    time: now,
    connected: connectionList.some((connection) => connection.connected),
    connections: connectionList,
    instrumentation: {
      nextOtelVerbose: ctx.verboseStatus,
    },
    counts: {
      requests: summary.totalRequests,
      failedRequests: summary.failedRequests,
      slowRequests: summary.slowRequests,
      spans: summary.spanCount,
      errors: summary.errorCount,
      databaseQueries: summary.databaseQueryCount,
    },
    sample: {
      lastReceivedAt: summary.lastReceivedAt,
      firstEventTime: summary.firstEventTime,
      lastEventTime: summary.lastEventTime,
      retentionMs: ctx.store.retentionMs,
    },
    store: {
      ...storeStats,
      revision: ctx.store.storeRevision,
      pinned: ctx.store.pinnedTraceIds.length,
    },
    server: {
      ...ctx.serverStats,
      sseClients: ctx.sseClients.size,
    },
    exporter: {
      droppedSpans: diagnostics.reduce((sum, entry) => sum + entry.droppedSpans, 0),
      droppedEvents: diagnostics.reduce((sum, entry) => sum + entry.droppedEvents, 0),
      lastError,
    },
    config: ctx.options.config,
  }
}

export function getCoverage(
ctx: CollectorContext,
now: number = Date.now(),
connectionList: ConnectionInfo[] = getConnections(ctx, now),
): CoverageReport {
  return computeCoverage({
    projectName: ctx.options.projectName,
    collectorVersion: ctx.version,
    now,
    config: ctx.options.config,
    connections: connectionList,
    verbose: ctx.verboseStatus,
    evidence: ctx.store.getCoverageEvidence(),
  })
}

/** Shared by `/api/summary` and the combined overview read. */
export function buildOverview(ctx: CollectorContext, now: number, connectionList: ConnectionInfo[]): OverviewResponse {
  // Build the report first: with autoPin enabled it may pin traces, and the
  // health payload below must report the resulting pinned count in the same
  // response rather than lagging one read behind.
  const report = getDiagnosticReport(ctx, now, connectionList)
  return {
    health: getHealth(ctx, now, connectionList),
    summary: ctx.store.summary(ctx.options.config.slowRequestMs),
    coverage: getCoverage(ctx, now, connectionList),
    diagnosticOverview: buildDiagnosticOverview(report),
    recentErrorGroups: ctx.store.getErrorGroups(5),
  }
}

/**
 * Returns the diagnostics report, rebuilding it only when the store revision
 * changes. Connection state is cheap to read and is overlaid on every call,
 * so a cached report still reflects the current runtime.
 */
export function getDiagnosticReport(
ctx: CollectorContext,
now: number = Date.now(),
connectionList: ConnectionInfo[] = getConnections(ctx, now),
): DiagnosticReport {
  ctx.store.prune()
  const revision = ctx.store.storeRevision
  if (!ctx.diagnosticCache || ctx.diagnosticCache.revision !== revision) {
    const snapshot = ctx.store.getDiagnosticSnapshot(ctx.options.config.slowRequestMs)
    const report = generateDiagnosticReport(snapshot, {
      projectName: ctx.options.projectName,
      collectorVersion: ctx.version,
      config: ctx.options.config.diagnostics,
      slowRequestMs: ctx.options.config.slowRequestMs,
      generatedAt: now,
      connected: connectionList.some((connection) => connection.connected),
      connectedInstances: connectionList.filter((connection) => connection.connected).length,
    })
    if (ctx.options.config.diagnostics.autoPin) {
      const interesting = new Set<string>()
      for (const finding of report.findings) {
        if (
          finding.ruleId === 'error-fingerprint' ||
          finding.ruleId === 'server-error-response' ||
          finding.ruleId === 'n-plus-one-queries' ||
          finding.ruleId === 'slow-request'
        ) {
          for (const traceId of finding.traceIds) interesting.add(traceId)
        }
      }
      ctx.store.autoPinInteresting([...interesting])
    }
    ctx.diagnosticCache = { revision: snapshot.revision, report }
  }
  const cached = ctx.diagnosticCache.report
  return {
    ...cached,
    generatedAt: now,
    sample: {
      ...cached.sample,
      connected: connectionList.some((connection) => connection.connected),
      connectedInstances: connectionList.filter((connection) => connection.connected).length,
    },
  }
}

/** Diagnostic detail reads need the snapshot behind the cached report. */
export function getDiagnosticState(ctx: CollectorContext): {
  report: DiagnosticReport
  snapshot: DiagnosticSnapshot
} {
  const now = Date.now()
  const connectionList = getConnections(ctx, now)
  const report = getDiagnosticReport(ctx, now, connectionList)
  const snapshot = ctx.store.getDiagnosticSnapshot(ctx.options.config.slowRequestMs)
  return { report, snapshot }
}

