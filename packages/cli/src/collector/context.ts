import type { IncomingMessage, ServerResponse } from 'node:http'
import type {
  CaseView,
  ConnectionInfo,
  CoverageReport,
  DiagnosticReport,
  DiagnosticSnapshot,
  HealthResponse,
  NextOtelVerboseStatus,
  OverviewResponse,
  SnapshotPayload,
  SnapshotSummary,
  StackNextConfig,
  StackNextInstance,
  StackNextExporterDiagnostics,
  TelemetryStore,
  TraceDetail,
} from '@stacknext/core'
import type {
  BaselineSummary,
  ComparisonSummaryItem,
  RunSummary,
  StoredRecords,
} from '@stacknext/regression'
import type { AgentActivityStore } from './agent-activity.js'
import type { SessionStore } from './session.js'
import type { SnapshotCache, SnapshotCacheEntry } from './snapshot-cache.js'
import type { TestRunRegistry } from './test-runs.js'

/** Hard cap on ingest / test-run request bodies, in bytes. */
export const MAX_BODY_BYTES = 2 * 1024 * 1024

export interface StartCollectorOptions {
  port: number
  token: string
  projectName: string
  config: StackNextConfig
  dashboardDir: string | null
  version?: string
  host?: string
  log?: (message: string) => void
  autoPort?: boolean
  sseHeartbeatMs?: number
  /**
   * Byte budget for retained snapshot views, estimated from the parsed payload
   * and detached store. Defaults to 32 MiB; snapshots whose estimate exceeds
   * the budget are served uncached.
   */
  snapshotCacheBytes?: number
  /** Project whose saved runs, baselines and comparisons are served read-only. */
  projectDir?: string
  /** Overrides environment/config inference, mainly for tests and `stacknext dev`. */
  nextOtelVerbose?: NextOtelVerboseStatus
}

export interface CollectorHandle {
  port: number
  url: string
  token: string
  store: TelemetryStore
  health: () => HealthResponse
  /**
   * Parsed snapshot views currently cached, for tests and diagnostics.
   * Present on handles returned by `startCollector`.
   */
  snapshotCacheStats?: () => { entries: number; bytes: number }
  /** Saves the current sample before shutdown when snapshots.autoOnExit is on. */
  saveSnapshotOnExit: () => Promise<SnapshotSummary | null>
  close: () => Promise<void>
}

export interface ConnectionRecord {
  info: Omit<ConnectionInfo, 'connected'>
  lastSeen: number
}

export interface SseClient {
  res: ServerResponse
}

interface ServerStats {
  rejectedRequests: number
  droppedPayload: number
  droppedMalformed: number
}

/**
 * Shared collector state passed to the handler modules extracted from
 * `startCollector`. One mutable object per collector process: handler
 * modules receive it explicitly instead of closing over server locals,
 * which keeps each module testable in isolation.
 */
export interface CollectorContext {
  options: StartCollectorOptions
  version: string
  host: string
  log: (message: string) => void
  store: TelemetryStore
  projectDir: string | undefined
  snapshotMaxBytes: number
  verboseStatus: NextOtelVerboseStatus
  startedAt: number
  dashboardUrl: string
  sessionStore: SessionStore
  agentActivity: AgentActivityStore
  agentsEnabled: boolean
  caseCache: Map<string, { mtimeMs: number; view: CaseView }>
  connections: Map<string, ConnectionRecord>
  sseClients: Set<SseClient>
  serverStats: ServerStats
  sequence: number
  diagnosticCache: { revision: number; report: DiagnosticReport } | null
  exportBodyCache: { revision: number; body: string } | null
  snapshotCache: SnapshotCache
  autoSave: { queue: Promise<void>; lastAutoErrorSnapshotAt: number }
  testRuns: TestRunRegistry

  getConnections: (now: number) => ConnectionInfo[]
  getHealth: (now?: number, connectionList?: ConnectionInfo[]) => HealthResponse
  getCoverage: (now?: number, connectionList?: ConnectionInfo[]) => CoverageReport
  buildOverview: (now: number, connectionList: ConnectionInfo[]) => OverviewResponse
  getDiagnosticReport: (now?: number, connectionList?: ConnectionInfo[]) => DiagnosticReport
  getDiagnosticState: () => { report: DiagnosticReport; snapshot: DiagnosticSnapshot }

  saveCurrentSnapshot: (
    source: SnapshotPayload['source'],
    saveOptions?: { label?: string; allowEmpty?: boolean },
  ) => Promise<SnapshotSummary | null>
  enqueueAutoErrorSnapshot: () => void
  snapshotView: (id: string) => Promise<SnapshotCacheEntry>
  sendSnapshotError: (response: ServerResponse, error: unknown) => void
  handleSnapshotWrite: (request: IncomingMessage, response: ServerResponse, url: URL) => Promise<void>
  handleSnapshotApi: (
    request: IncomingMessage,
    response: ServerResponse,
    url: URL,
    id: string,
    suffix: string,
  ) => Promise<void>

  traceWithDiagnostics: (detail: TraceDetail) => TraceDetail
  recordConnection: (
    instance: StackNextInstance,
    diagnostics: StackNextExporterDiagnostics | undefined,
    now: number,
  ) => void
  broadcast: (event: string, payload: unknown) => void
  isReadAuthorized: (request: IncomingMessage) => boolean
  isIngestAuthorized: (request: IncomingMessage) => boolean

  serveIndex: (response: ServerResponse, cookies: boolean) => Promise<void>
  serveStatic: (
    pathname: string,
    request: IncomingMessage,
    response: ServerResponse,
    setSession: boolean,
  ) => Promise<boolean>
  handleIngest: (request: IncomingMessage, response: ServerResponse) => Promise<void>
  handlePinWrite: (request: IncomingMessage, response: ServerResponse, url: URL) => Promise<void>
  handleTestRunWrite: (
    request: IncomingMessage,
    response: ServerResponse,
    url: URL,
  ) => Promise<void>
  handleSse: (request: IncomingMessage, response: ServerResponse) => void

  savedRuns: () => Promise<StoredRecords<RunSummary>>
  savedBaselines: () => Promise<StoredRecords<BaselineSummary>>
  savedComparisons: () => Promise<StoredRecords<ComparisonSummaryItem>>
  sendStorageError: (response: ServerResponse, error: unknown, label: string) => void
  cachedCaseView: (id: string) => Promise<CaseView | null>
  handleApi: (request: IncomingMessage, response: ServerResponse, url: URL) => Promise<void>
}
