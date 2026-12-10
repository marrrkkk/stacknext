import { stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type {
  AgentsResponse,
  AgentReadsResponse,
  AgentSessionResponse,
  CaseView,
  CombinedOverviewResponse,
  DatabaseQueryListItem,
  ErrorDetailResponse,
  ErrorListResponse,
  PageResult,
  SnapshotListResponse,
  ExportResponse,
  TraceListResult,
} from '@stacknext/core'
import {
  listAllBaselines,
  listAllComparisons,
  listAllRuns,
  loadBaseline,
  loadComparison,
  loadRun,
  RegressionStorageError,
  type BaselineSummary,
  type ComparisonSummaryItem,
  type RunSummary,
  type StoredRecords,
} from '@stacknext/regression'
import { getDiagnosticDetail, listDiagnosticFindings } from '@stacknext/diagnostics'
import type { CollectorContext } from './context.js'
import {
  databaseFiltersFromSearch,
  diagnosticFiltersFromSearch,
  errorFiltersFromSearch,
  filtersFromSearch,
  queryNumber,
  sendError,
  sendJson,
  sendJsonBody,
} from './http.js'
import { caseEventPath, isValidCaseId, listCaseViews, loadCaseView } from '../cases-storage.js'
import { isRecordId, isSessionId } from './agent-activity.js'
import { isSnapshotId, listSnapshots } from '@stacknext/core/snapshots'

function pageItems<T>(items: T[], searchParams: URLSearchParams, invalid = 0): {
  items: T[]
  total: number
  limit: number
  offset: number
  invalid: number
} {
  const limit = Math.min(Math.max(queryNumber(searchParams.get('limit')) ?? 50, 1), 200)
  const offset = Math.max(queryNumber(searchParams.get('offset')) ?? 0, 0)
  return {
    items: items.slice(offset, offset + limit),
    total: items.length,
    limit,
    offset,
    invalid,
  }
}

export async function savedRuns(ctx: CollectorContext): Promise<StoredRecords<RunSummary>> {
  if (!ctx.options.projectDir) return { items: [], invalid: 0 }
  try {
    return await listAllRuns(ctx.options.projectDir)
  } catch (error) {
    ctx.log(`could not list saved test runs: ${error instanceof Error ? error.message : String(error)}`)
    return { items: [], invalid: 0 }
  }
}

export async function savedBaselines(ctx: CollectorContext): Promise<StoredRecords<BaselineSummary>> {
  if (!ctx.options.projectDir) return { items: [], invalid: 0 }
  return listAllBaselines(ctx.options.projectDir)
}

export async function savedComparisons(ctx: CollectorContext): Promise<StoredRecords<ComparisonSummaryItem>> {
  if (!ctx.options.projectDir) return { items: [], invalid: 0 }
  return listAllComparisons(ctx.options.projectDir)
}

export function sendStorageError(
  ctx: CollectorContext,
  response: ServerResponse,
  error: unknown,
  label: string,
): void {
  if (error instanceof RegressionStorageError) {
    if (error.code === 'not-found') {
      sendError(response, 404, `${label} not found`)
      return
    }
    sendError(response, 422, error.message)
    return
  }
  ctx.log(
    `could not read ${label.toLowerCase()}: ${error instanceof Error ? error.message : String(error)}`,
  )
  sendError(response, 500, `Could not read ${label.toLowerCase()}`)
}

/** Small bounded view cache keyed by the event file's mtime. Never mutates. */
export async function cachedCaseView(ctx: CollectorContext, id: string): Promise<CaseView | null> {
  if (!ctx.options.projectDir || !isValidCaseId(id)) return null
  const file = caseEventPath(ctx.options.projectDir, id)
  let mtimeMs = 0
  try {
    mtimeMs = (await stat(file)).mtimeMs
  } catch {
    ctx.caseCache.delete(id)
    return null
  }
  const cached = ctx.caseCache.get(id)
  if (cached && cached.mtimeMs === mtimeMs) return cached.view
  const view = await loadCaseView(ctx.options.projectDir, id)
  if (!view) return null
  ctx.caseCache.set(id, { mtimeMs, view })
  if (ctx.caseCache.size > 32) {
    const oldest = ctx.caseCache.keys().next().value
    if (oldest) ctx.caseCache.delete(oldest)
  }
  return view
}

export async function handleApi(
  ctx: CollectorContext,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
): Promise<void> {
  const pathname = url.pathname
  if (pathname === '/api/ping') {
    sendJson(response, 200, {
      ok: true,
      name: 'stacknext',
      version: ctx.version,
    })
    return
  }
  if (pathname === '/api/stream') {
    if (!ctx.isReadAuthorized(request)) {
      sendError(response, 401, 'Unauthorized')
      return
    }
    ctx.handleSse(request, response)
    return
  }
  if (!ctx.isReadAuthorized(request)) {
    ctx.serverStats.rejectedRequests += 1
    sendError(response, 401, 'Unauthorized')
    return
  }

  if (pathname === '/api/health') {
    sendJson(response, 200, ctx.getHealth())
    return
  }
  if (pathname === '/api/summary') {
    const now = Date.now()
    sendJson(response, 200, ctx.buildOverview(now, ctx.getConnections(now)))
    return
  }
  if (pathname === '/api/overview') {
    const now = Date.now()
    const connectionList = ctx.getConnections(now)
    const payload: CombinedOverviewResponse = {
      ...ctx.buildOverview(now, connectionList),
      requests: ctx.store.listRequests(
        filtersFromSearch(url.searchParams),
        ctx.options.config.slowRequestMs,
      ),
    }
    sendJson(response, 200, payload)
    return
  }
  if (pathname === '/api/agents') {
    if (!ctx.agentsEnabled) {
      sendJson(response, 200, {
        enabled: false,
        sessions: [],
        total: 0,
        dropped: 0,
      } satisfies AgentsResponse)
      return
    }
    const recordId = url.searchParams.get('recordId')
    if (recordId !== null) {
      if (!isRecordId(recordId)) {
        sendError(response, 400, 'Invalid recordId')
        return
      }
      const reads = ctx.agentActivity.byRecord(recordId, 50)
      const sessionIds = [...new Set(reads.map((read) => read.sessionId))]
      const sessions = ctx.agentActivity
        .sessions()
        .filter((session) => sessionIds.includes(session.sessionId))
      sendJson(response, 200, { sessions, reads } satisfies AgentReadsResponse)
      return
    }
    const sessions = ctx.agentActivity.sessions()
    sendJson(response, 200, {
      enabled: true,
      sessions,
      total: sessions.length,
      dropped: ctx.agentActivity.droppedCount,
    } satisfies AgentsResponse)
    return
  }
  const agentMatch = pathname.match(/^\/api\/agents\/([^/]+)$/)
  if (agentMatch) {
    const sessionId = agentMatch[1] ?? ''
    if (!ctx.agentsEnabled || !isSessionId(sessionId)) {
      sendError(response, 404, 'Agent session not found')
      return
    }
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') ?? 50)))
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0))
    const page = ctx.agentActivity.eventsFor(sessionId, limit, offset)
    const session = ctx.agentActivity.session(sessionId)
    if (!session) {
      sendError(response, 404, 'Agent session not found')
      return
    }
    sendJson(response, 200, {
      session,
      events: page.events,
      total: page.total,
      limit,
      offset,
    } satisfies AgentSessionResponse)
    return
  }
  if (pathname === '/api/cases' || pathname.startsWith('/api/cases/')) {
    if (!ctx.options.projectDir) {
      sendJson(response, 200, { items: [], total: 0, limit: 50, offset: 0, dropped: 0 })
      return
    }
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') ?? 50)))
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0))
    if (pathname === '/api/cases') {
      const { items, dropped } = await listCaseViews(ctx.options.projectDir)
      sendJson(response, 200, {
        items: items.slice(offset, offset + limit),
        total: items.length,
        limit,
        offset,
        dropped,
      })
      return
    }
    const id = decodeURIComponent(pathname.slice('/api/cases/'.length))
    const view = await cachedCaseView(ctx, id)
    if (!view) {
      sendError(response, 404, 'Case not found')
      return
    }
    sendJson(response, 200, view)
    return
  }
  if (pathname === '/api/coverage') {
    sendJson(response, 200, ctx.getCoverage())
    return
  }
  if (pathname === '/api/test-runs') {
    try {
      const live = ctx.testRuns.list()
      const seen = new Set(live.map((run) => run.id))
      const disk = await savedRuns(ctx)
      const all = [...live, ...disk.items.filter((run) => !seen.has(run.id))].sort(
        (left, right) =>
          right.createdAt - left.createdAt ||
          (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
      )
      sendJson(response, 200, pageItems(all, url.searchParams, disk.invalid))
    } catch (error) {
      sendStorageError(ctx, response, error, 'Test runs')
    }
    return
  }
  if (pathname.startsWith('/api/test-runs/')) {
    const id = decodeURIComponent(pathname.slice('/api/test-runs/'.length))
    if (!/^run-[0-9a-f]{16}$/.test(id)) {
      sendError(response, 400, 'Invalid test run id')
      return
    }
    const live = ctx.testRuns.get(id)
    if (live) {
      sendJson(response, 200, live)
      return
    }
    if (!ctx.options.projectDir) {
      sendError(response, 404, 'Test run not found')
      return
    }
    try {
      sendJson(response, 200, await loadRun(ctx.options.projectDir, id))
    } catch (error) {
      sendStorageError(ctx, response, error, 'Test run')
    }
    return
  }
  if (pathname === '/api/baselines') {
    if (!ctx.options.projectDir) {
      sendJson(response, 200, pageItems<BaselineSummary>([], url.searchParams))
      return
    }
    try {
      const records = await savedBaselines(ctx)
      sendJson(response, 200, pageItems(records.items, url.searchParams, records.invalid))
    } catch (error) {
      sendStorageError(ctx, response, error, 'Baselines')
    }
    return
  }
  if (pathname.startsWith('/api/baselines/')) {
    const id = decodeURIComponent(pathname.slice('/api/baselines/'.length))
    if (!/^base-[0-9a-f]{16}$/.test(id)) {
      sendError(response, 400, 'Invalid baseline id')
      return
    }
    if (!ctx.options.projectDir) {
      sendError(response, 404, 'Baseline not found')
      return
    }
    try {
      sendJson(response, 200, await loadBaseline(ctx.options.projectDir, id))
    } catch (error) {
      sendStorageError(ctx, response, error, 'Baseline')
    }
    return
  }
  if (pathname === '/api/comparisons') {
    if (!ctx.options.projectDir) {
      sendJson(response, 200, pageItems<ComparisonSummaryItem>([], url.searchParams))
      return
    }
    try {
      const records = await savedComparisons(ctx)
      sendJson(response, 200, pageItems(records.items, url.searchParams, records.invalid))
    } catch (error) {
      sendStorageError(ctx, response, error, 'Comparisons')
    }
    return
  }
  if (pathname.startsWith('/api/comparisons/')) {
    const id = decodeURIComponent(pathname.slice('/api/comparisons/'.length))
    if (!/^cmp-[0-9a-f]{16}$/.test(id)) {
      sendError(response, 400, 'Invalid comparison id')
      return
    }
    if (!ctx.options.projectDir) {
      sendError(response, 404, 'Comparison not found')
      return
    }
    try {
      sendJson(response, 200, await loadComparison(ctx.options.projectDir, id))
    } catch (error) {
      sendStorageError(ctx, response, error, 'Comparison')
    }
    return
  }
  if (pathname === '/api/diagnostics') {
    const parsed = diagnosticFiltersFromSearch(url.searchParams)
    if (parsed.error) {
      sendError(response, 400, parsed.error)
      return
    }
    const state = ctx.getDiagnosticState()
    sendJson(response, 200, listDiagnosticFindings(state.report, parsed.filters))
    return
  }
  if (pathname.startsWith('/api/diagnostics/')) {
    const id = decodeURIComponent(pathname.slice('/api/diagnostics/'.length))
    if (!/^diag-[0-9a-f]{8}-[0-9a-f]{8}$/.test(id)) {
      sendError(response, 400, 'Invalid diagnostic id')
      return
    }
    const state = ctx.getDiagnosticState()
    const detail = getDiagnosticDetail(state.report, id, state.snapshot)
    if (!detail) {
      sendError(response, 404, 'Diagnostic not found')
      return
    }
    sendJson(response, 200, detail)
    return
  }
  if (pathname === '/api/config') {
    sendJson(response, 200, {
      config: ctx.options.config,
      projectName: ctx.options.projectName,
      version: ctx.version,
      instrumentation: {
        nextOtelVerbose: ctx.verboseStatus,
      },
      limitations: [
        'Next.js built-in spans are limited to the operations Next.js exposes through OpenTelemetry.',
        'Server Components are not individually traced; route render spans are captured instead.',
        'Server Actions are not automatically identified by name. Use withStackNextAction() for successful actions.',
        'Drizzle Logger does not expose query duration; durations are null for Drizzle queries.',
        'Edge Runtime and production deployments are not supported.',
      ],
    })
    return
  }
  if (pathname === '/api/requests') {
    sendJson(
      response,
      200,
      ctx.store.listRequests(filtersFromSearch(url.searchParams), ctx.options.config.slowRequestMs),
    )
    return
  }
  if (pathname === '/api/traces') {
    const result: TraceListResult = ctx.store.listTraces(
      filtersFromSearch(url.searchParams),
      ctx.options.config.slowRequestMs,
    )
    sendJson(response, 200, result)
    return
  }
  if (pathname.startsWith('/api/traces/')) {
    const traceId = pathname.slice('/api/traces/'.length)
    if (!/^[0-9a-f]{32}$/i.test(traceId)) {
      sendError(response, 400, 'Invalid trace id')
      return
    }
    const detail = ctx.store.getTrace(traceId, ctx.options.config.slowRequestMs)
    if (!detail) {
      sendError(response, 404, 'Trace not found')
      return
    }
    sendJson(response, 200, ctx.traceWithDiagnostics(detail))
    return
  }
  if (pathname === '/api/errors') {
    const result = ctx.store.listErrors(errorFiltersFromSearch(url.searchParams))
    const payload: ErrorListResponse = {
      items: result.items,
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      groups: result.groups,
    }
    sendJson(response, 200, payload)
    return
  }
  if (pathname.startsWith('/api/errors/')) {
    const id = decodeURIComponent(pathname.slice('/api/errors/'.length))
    if (!id || id.length > 128) {
      sendError(response, 400, 'Invalid error id')
      return
    }
    const detail = ctx.store.getError(id, ctx.options.config.slowRequestMs)
    if (!detail) {
      sendError(response, 404, 'Error not found')
      return
    }
    const payload: ErrorDetailResponse = detail
    sendJson(response, 200, payload)
    return
  }
  if (pathname === '/api/database') {
    const result: PageResult<DatabaseQueryListItem> = ctx.store.listDatabaseQueries(
      databaseFiltersFromSearch(url.searchParams),
    )
    sendJson(response, 200, result)
    return
  }
  if (pathname === '/api/snapshots') {
    if (!ctx.projectDir) {
      const empty: SnapshotListResponse = {
        items: [],
        total: 0,
        limit: 50,
        offset: 0,
        invalid: 0,
      }
      sendJson(response, 200, empty)
      return
    }
    try {
      const page = await listSnapshots(ctx.projectDir, {
        ...(queryNumber(url.searchParams.get('limit')) !== undefined
          ? { limit: queryNumber(url.searchParams.get('limit')) }
          : {}),
        ...(queryNumber(url.searchParams.get('offset')) !== undefined
          ? { offset: queryNumber(url.searchParams.get('offset')) }
          : {}),
      })
      const payload: SnapshotListResponse = page
      sendJson(response, 200, payload)
    } catch (error) {
      ctx.sendSnapshotError(response, error)
    }
    return
  }
  if (pathname.startsWith('/api/snapshots/')) {
    const match = /^\/api\/snapshots\/([^/]+)(\/.*)?$/.exec(pathname)
    const id = match?.[1] ? decodeURIComponent(match[1]) : ''
    if (!isSnapshotId(id)) {
      sendError(response, 400, 'Invalid snapshot id')
      return
    }
    await ctx.handleSnapshotApi(request, response, url, id, match?.[2] ?? '')
    return
  }
  if (pathname === '/api/export') {
    const revision = ctx.store.storeRevision
    if (!ctx.exportBodyCache || ctx.exportBodyCache.revision !== revision) {
      const data = ctx.store.exportAll()
      const payload: ExportResponse = {
        format: 'stacknext-export',
        version: 1,
        exportedAt: Date.now(),
        projectName: ctx.options.projectName,
        collectorVersion: ctx.version,
        config: ctx.options.config,
        spans: data.spans,
        errors: data.errors,
        databaseQueries: data.databaseQueries,
        stats: {
          requests: ctx.store.summary(ctx.options.config.slowRequestMs).totalRequests,
          errors: data.errors.length,
          databaseQueries: data.databaseQueries.length,
          spans: data.spans.length,
        },
        diagnostics: ctx.getDiagnosticReport(),
        limitations: [
          'Bodies, headers, cookies and SQL bind parameters are not stored.',
          'Drizzle Logger does not expose query duration.',
          'Edge Runtime is not supported.',
        ],
      }
      ctx.exportBodyCache = { revision, body: JSON.stringify(payload) }
    }
    sendJsonBody(response, 200, ctx.exportBodyCache.body, {
      'content-disposition': `attachment; filename="stacknext-${ctx.options.projectName.replace(/[^a-z0-9_-]+/gi, '-')}-${Date.now()}.json"`,
    })
    return
  }
  sendError(response, 404, 'Not found')
}

