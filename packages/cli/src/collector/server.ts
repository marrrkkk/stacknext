import { access } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import {
  TelemetryStore,
  nextOtelVerboseStatus,
  type ConnectionInfo,
  type SnapshotSummary,
  type CaseView,
} from '@stacknext/core'
import { TestRunRegistry } from './test-runs.js'
import {
  AgentActivityStore,
  evidenceIdsFromPath,
  isSessionId,
} from './agent-activity.js'
import { CLI_VERSION } from '../version.js'
import {
  sendError,
  hostAllowed,
  originAllowed,
  listen,
  headerValue,
} from './http.js'
import { SessionStore } from './session.js'
import {
  SnapshotCache,
} from './snapshot-cache.js'
import type {
  CollectorContext,
  StartCollectorOptions,
  CollectorHandle,
  SseClient,
} from './context.js'
import * as readState from './read-state.js'
import * as snapshotHandlers from './snapshot-handlers.js'
import * as authHandlers from './auth.js'
import * as ingestHandlers from './ingest-handlers.js'
import * as staticHandlers from './static.js'
import { handleSse as handleSseModule, startSseHeartbeat } from './sse.js'
import * as testRunHandlers from './test-run-handlers.js'
import * as readApi from './read-api.js'

export type { CollectorHandle, StartCollectorOptions } from './context.js'

const VERSION = CLI_VERSION
const REQUEST_TIMEOUT_MS = 15_000
const HEADERS_TIMEOUT_MS = 10_000
const KEEP_ALIVE_TIMEOUT_MS = 5_000
interface ConnectionRecord {
  info: Omit<ConnectionInfo, 'connected'>
  lastSeen: number
}


export async function resolveDashboardDir(): Promise<string> {
  const candidates: string[] = []
  if (process.env.STACKNEXT_DASHBOARD_DIR) {
    candidates.push(path.resolve(process.env.STACKNEXT_DASHBOARD_DIR))
  }
  try {
    const require = createRequire(import.meta.url)
    const packageJsonPath = require.resolve('@stacknext/dashboard/package.json')
    candidates.push(path.join(path.dirname(packageJsonPath), 'dist'))
  } catch {
    // Workspace fallback below.
  }
  const moduleDir = path.dirname(fileURLToPath(import.meta.url))
  candidates.push(path.resolve(moduleDir, '../../../dashboard/dist'))
  candidates.push(path.resolve(moduleDir, '../../dashboard/dist'))
  candidates.push(path.resolve(process.cwd(), 'packages/dashboard/dist'))
  for (const candidate of candidates) {
    try {
      await access(path.join(candidate, 'index.html'))
      return candidate
    } catch {
      // Keep searching.
    }
  }
  throw new Error(
    'Dashboard build not found. Run "pnpm build" (or "pnpm --filter @stacknext/dashboard build") before starting StackNext.',
  )
}

export async function startCollector(options: StartCollectorOptions): Promise<CollectorHandle> {
  const host = options.host ?? '127.0.0.1'
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw new Error('StackNext collector may only bind to a loopback address')
  }
  if (options.token.length < 16) {
    throw new Error('Collector token must be at least 16 characters')
  }
  const log = options.log ?? (() => undefined)
  const store = new TelemetryStore({
    maxSpans: options.config.collector.maxSpans,
    retentionMs: options.config.collector.retentionMs,
  })
  const verboseStatus =
    options.nextOtelVerbose ??
    nextOtelVerboseStatus(
      options.config.instrumentation.verbose,
      process.env.NEXT_OTEL_VERBOSE,
    )
  const startedAt = Date.now()
  const sessionStore = new SessionStore()
  const agentActivity = new AgentActivityStore()
  const agentsEnabled = options.config.agents.audit
  const caseCache = new Map<string, { mtimeMs: number; view: CaseView }>()
  const connections = new Map<string, ConnectionRecord>()
  const sseClients = new Set<SseClient>()
  const serverStats = {
    rejectedRequests: 0,
    droppedPayload: 0,
    droppedMalformed: 0,
  }
  let port = options.port



  const snapshotCache = new SnapshotCache(options.snapshotCacheBytes)

  const ctx: CollectorContext = {
    options,
    version: options.version ?? VERSION,
    host,
    log,
    store,
    projectDir: options.projectDir,
    snapshotMaxBytes: options.config.snapshots.maxBytes,
    verboseStatus,
    startedAt,
    dashboardUrl: `http://${host}:${port}`,
    sessionStore,
    agentActivity,
    agentsEnabled,
    caseCache,
    connections,
    sseClients,
    serverStats,
    sequence: 0,
    diagnosticCache: null,
    exportBodyCache: null,
    snapshotCache,
    autoSave: { queue: Promise.resolve(), lastAutoErrorSnapshotAt: 0 },
    testRuns: undefined as unknown as TestRunRegistry,
    getConnections: (now: number) => readState.getConnections(ctx, now),
    getHealth: (now?: number, connectionList?: ConnectionInfo[]) =>
      readState.getHealth(ctx, now, connectionList),
    getCoverage: (now?: number, connectionList?: ConnectionInfo[]) =>
      readState.getCoverage(ctx, now, connectionList),
    buildOverview: (now: number, connectionList: ConnectionInfo[]) =>
      readState.buildOverview(ctx, now, connectionList),
    getDiagnosticReport: (now?: number, connectionList?: ConnectionInfo[]) =>
      readState.getDiagnosticReport(ctx, now, connectionList),
    getDiagnosticState: () => readState.getDiagnosticState(ctx),
    saveCurrentSnapshot: (source, saveOptions) =>
      snapshotHandlers.saveCurrentSnapshot(ctx, source, saveOptions),
    enqueueAutoErrorSnapshot: () => snapshotHandlers.enqueueAutoErrorSnapshot(ctx),
    snapshotView: (id) => snapshotHandlers.snapshotView(ctx, id),
    sendSnapshotError: (response, error) =>
      snapshotHandlers.sendSnapshotError(ctx, response, error),
    handleSnapshotWrite: (request, response, url) =>
      snapshotHandlers.handleSnapshotWrite(ctx, request, response, url),
    handleSnapshotApi: (request, response, url, id, suffix) =>
      snapshotHandlers.handleSnapshotApi(ctx, request, response, url, id, suffix),
    traceWithDiagnostics: (detail) => ingestHandlers.traceWithDiagnostics(ctx, detail),
    recordConnection: (instance, diagnostics, now) =>
      ingestHandlers.recordConnection(ctx, instance, diagnostics, now),
    broadcast: (event, payload) => ingestHandlers.broadcast(ctx, event, payload),
    isReadAuthorized: (request) => authHandlers.isReadAuthorized(ctx, request),
    isIngestAuthorized: (request) => authHandlers.isIngestAuthorized(ctx, request),
    serveIndex: (response, cookies) => staticHandlers.serveIndex(ctx, response, cookies),
    serveStatic: (pathname, request, response, setSession) =>
      staticHandlers.serveStatic(ctx, pathname, request, response, setSession),
    handleIngest: (request, response) => ingestHandlers.handleIngest(ctx, request, response),
    handlePinWrite: (request, response, url) =>
      ingestHandlers.handlePinWrite(ctx, request, response, url),
    handleTestRunWrite: (request, response, url) =>
      testRunHandlers.handleTestRunWrite(ctx, request, response, url),
    handleSse: (request, response) => handleSseModule(ctx, request, response),
    savedRuns: () => readApi.savedRuns(ctx),
    savedBaselines: () => readApi.savedBaselines(ctx),
    savedComparisons: () => readApi.savedComparisons(ctx),
    sendStorageError: (response, error, label) =>
      readApi.sendStorageError(ctx, response, error, label),
    cachedCaseView: (id) => readApi.cachedCaseView(ctx, id),
    handleApi: (request, response, url) => readApi.handleApi(ctx, request, response, url),
  }

  const getConnections = ctx.getConnections
  const getHealth = ctx.getHealth
  const getDiagnosticReport = ctx.getDiagnosticReport

  const saveCurrentSnapshot = ctx.saveCurrentSnapshot


  ctx.testRuns = new TestRunRegistry({
    slowRequestMs: options.config.slowRequestMs,
    isConnected: () => getConnections(Date.now()).some((connection) => connection.connected),
    getDiagnosticReport,
    lookupTrace: (traceId) =>
      store.getTrace(traceId, options.config.slowRequestMs) ?? null,
  })

  const heartbeatInterval = startSseHeartbeat(ctx)

  const serveIndex = ctx.serveIndex
  const serveStatic = ctx.serveStatic
  const handleIngest = ctx.handleIngest
  const handlePinWrite = ctx.handlePinWrite
  const handleTestRunWrite = ctx.handleTestRunWrite

  const requestHandler = async (
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> => {
    response.setHeader('x-stacknext', options.version ?? VERSION)
    if (!hostAllowed(request.headers.host)) {
      serverStats.rejectedRequests += 1
      sendError(response, 403, 'Invalid Host header')
      return
    }
    const origin = request.headers.origin
    if (origin && !originAllowed(origin, port)) {
      serverStats.rejectedRequests += 1
      sendError(response, 403, 'Cross-origin requests are not allowed')
      return
    }
    if (request.headers['sec-fetch-site'] === 'cross-site') {
      serverStats.rejectedRequests += 1
      sendError(response, 403, 'Cross-site requests are not allowed')
      return
    }
    const url = new URL(request.url ?? '/', `http://${host}:${port}`)
    try {
      if (url.pathname === '/__stacknext/v1/ingest') {
        if (request.method !== 'POST') {
          response.setHeader('allow', 'POST')
          sendError(response, 405, 'Method not allowed')
          return
        }
        await handleIngest(request, response)
        return
      }
      if (url.pathname.startsWith('/api/')) {
        const pinWrite = /^\/api\/pins\/[0-9a-f]{32}\/?$/i.test(url.pathname)
        if (
          pinWrite &&
          (request.method === 'POST' || request.method === 'DELETE')
        ) {
          await handlePinWrite(request, response, url)
          return
        }
        const testRunWrite =
          url.pathname === '/api/test-runs' ||
          url.pathname.startsWith('/api/test-runs/')
        const snapshotWrite =
          url.pathname === '/api/snapshots' ||
          url.pathname.startsWith('/api/snapshots/')
        if (request.method === 'POST' && testRunWrite) {
          await handleTestRunWrite(request, response, url)
          return
        }
        if (request.method === 'POST' && url.pathname === '/api/snapshots/import') {
          await ctx.handleSnapshotWrite(request, response, url)
          return
        }
        if (
          request.method === 'POST' &&
          (url.pathname === '/api/snapshots' || url.pathname === '/api/snapshots/')
        ) {
          await ctx.handleSnapshotWrite(request, response, url)
          return
        }
        if (request.method === 'DELETE' && /^\/api\/snapshots\/[^/]+\/?$/.test(url.pathname)) {
          await ctx.handleSnapshotWrite(request, response, url)
          return
        }
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          response.setHeader(
            'allow',
            testRunWrite
              ? 'GET, HEAD, POST'
              : snapshotWrite
                ? 'GET, HEAD, POST, DELETE'
                : 'GET, HEAD',
          )
          sendError(response, 405, 'Method not allowed')
          return
        }
        const readStartedAt = Date.now()
        await ctx.handleApi(request, response, url)
        if (agentsEnabled) {
          const sessionHeader = request.headers['x-stacknext-agent-session']
          const sessionId = Array.isArray(sessionHeader) ? sessionHeader[0] : sessionHeader
          if (sessionId && isSessionId(sessionId)) {
            agentActivity.record({
              sessionId,
              clientName: headerValue(request.headers['x-stacknext-client']),
              clientVersion: headerValue(request.headers['x-stacknext-client-version']),
              tool: headerValue(request.headers['x-stacknext-tool']),
              pathname: url.pathname,
              filterKeys: [...url.searchParams.keys()],
              evidenceIds: evidenceIdsFromPath(url.pathname),
              status: response.statusCode,
              durationMs: Date.now() - readStartedAt,
              at: Date.now(),
            })
          }
        }
        if (request.method === 'HEAD') request.resume()
        return
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.setHeader('allow', 'GET, HEAD')
        sendError(response, 405, 'Method not allowed')
        return
      }
      const served = await serveStatic(url.pathname, request, response, true)
      if (!served) {
        if (url.pathname.includes('.')) {
          sendError(response, 404, 'Asset not found')
        } else {
          sessionStore.sessionForRequest(request, response)
          await serveIndex(response, true)
        }
      }
    } catch (error) {
      log(
        `collector request failed: ${error instanceof Error ? error.message : String(error)}`,
      )
      if (!response.headersSent) {
        sendError(response, 500, 'Internal collector error')
      } else {
        response.destroy()
      }
    }
  }

  const server = createServer((request, response) => {
    void requestHandler(request, response)
  })
  server.requestTimeout = REQUEST_TIMEOUT_MS
  server.headersTimeout = HEADERS_TIMEOUT_MS
  server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT_MS

  const maxPortAttempts = options.autoPort === false ? 1 : 25
  let lastError: unknown = null
  let actualPort: number | null = null
  for (let attempt = 0; attempt < maxPortAttempts; attempt += 1) {
    try {
      actualPort = await listen(server, port, host)
      break
    } catch (error) {
      lastError = error
      if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
      if (port === 0) throw error
      port += 1
    }
  }
  if (actualPort === null) {
    throw new Error(
      `Could not find an available dashboard port near ${options.port}: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`,
    )
  }
  port = actualPort
  ctx.dashboardUrl = `http://${host === '127.0.0.1' ? '127.0.0.1' : host}:${port}`

  const saveSnapshotOnExit = async (): Promise<SnapshotSummary | null> => {
    if (!options.config.snapshots.autoOnExit) return null
    await ctx.autoSave.queue
    try {
      const saved = await saveCurrentSnapshot('exit')
      if (saved) log(`exit snapshot saved (${saved.id})`)
      return saved
    } catch (error) {
      log(
        `exit snapshot failed: ${error instanceof Error ? error.message : String(error)}`,
      )
      return null
    }
  }

  let closing = false
  const close = async (): Promise<void> => {
    if (closing) return
    closing = true
    clearInterval(heartbeatInterval)
    for (const client of sseClients) {
      try {
        client.res.write(
          `event: shutdown\ndata: ${JSON.stringify({ type: 'shutdown', time: Date.now() })}\n\n`,
        )
        client.res.end()
      } catch {
        // Ignore clients that already disconnected.
      }
    }
    sseClients.clear()
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        server.closeAllConnections()
        resolve()
      }, 2_000)
      timeout.unref()
      server.close(() => {
        clearTimeout(timeout)
        resolve()
      })
      server.closeIdleConnections()
    })
    store.clear()
    sessionStore.clear()
    connections.clear()
    snapshotCache.clear()
  }

  return {
    port,
    url: ctx.dashboardUrl,
    token: options.token,
    store,
    health: getHealth,
    snapshotCacheStats: () => snapshotCache.stats(),
    saveSnapshotOnExit,
    close,
  }
}
