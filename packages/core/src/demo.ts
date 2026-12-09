import type {
  StackNextDatabaseQueryInput,
  StackNextErrorInput,
  StackNextIngestEnvelope,
  StackNextSpanInput,
} from './types.js'

/**
 * A bounded, fully synthetic demo sample. It contains only public example-app
 * route names and redacted SQL shapes — no real identifiers, secrets, bodies,
 * headers or machine/user data. It is intended for a dedicated preview
 * collector and must never be merged into a live capture store.
 */
export const DEMO_PROJECT_NAME = 'StackNext demo'
export const DEMO_TRACE_COUNT = 6

const DEMO_SERVICE = 'example-app'
const DEMO_SDK = 'demo'
const BASE = 1_700_000_000_000

function hex(value: number, length: number): string {
  return value.toString(16).padStart(length, '0')
}

function traceId(index: number): string {
  return hex(index + 1, 32)
}

function spanId(trace: number, index: number): string {
  return hex(trace * 100 + index + 1, 16)
}

function requestSpan(
  trace: number,
  route: string,
  method: string,
  statusCode: number,
  durationMs: number,
  startOffset: number,
): StackNextSpanInput {
  const startTime = BASE + startOffset
  return {
    traceId: traceId(trace),
    spanId: spanId(trace, 0),
    name: `${method} ${route}`,
    kind: 'server',
    startTime,
    endTime: startTime + durationMs,
    durationMs,
    status: statusCode >= 500 ? 'error' : 'ok',
    serviceName: DEMO_SERVICE,
    route,
    method,
    statusCode,
    nextSpanType: 'BaseServer.handleRequest',
    attributes: {},
    events: [],
    resource: { 'service.name': DEMO_SERVICE },
  }
}

function childSpan(
  trace: number,
  index: number,
  name: string,
  durationMs: number,
  startOffset: number,
  category: 'database' | 'fetch' | 'custom',
): StackNextSpanInput {
  const startTime = BASE + startOffset
  return {
    traceId: traceId(trace),
    spanId: spanId(trace, index),
    parentSpanId: spanId(trace, 0),
    name,
    kind: category === 'fetch' ? 'client' : 'internal',
    startTime,
    endTime: startTime + durationMs,
    durationMs,
    status: 'ok',
    serviceName: DEMO_SERVICE,
    attributes: {},
    events: [],
    resource: { 'service.name': DEMO_SERVICE },
  }
}

function query(
  trace: number,
  id: number,
  shape: string,
  durationMs: number | null,
  timestamp: number,
  withSpanId = true,
): StackNextDatabaseQueryInput {
  return {
    id: `demo-q-${trace}-${id}`,
    traceId: traceId(trace),
    // Attach to the matching child span so request attribution succeeds.
    ...(withSpanId ? { spanId: spanId(trace, id) } : {}),
    timestamp,
    durationMs,
    sql: shape,
    databaseSystem: 'sqlite',
    operation: 'SELECT',
    success: true,
    source: 'drizzle',
    attributes: {},
  }
}

function error(
  trace: number,
  message: string,
  timestamp: number,
): StackNextErrorInput {
  return {
    id: `demo-e-${trace}`,
    message,
    name: 'Error',
    timestamp,
    route: '/api/error',
    method: 'GET',
    traceId: traceId(trace),
    attributes: {},
  }
}

/**
 * Builds a deterministic demo envelope with:
 * - a slow request,
 * - an N+1-shaped route with repeated redacted query fingerprints,
 * - a repeated external fetch,
 * - an error route, and
 * - a clean route for contrast.
 */
export function buildDemoEnvelope(): StackNextIngestEnvelope {
  const spans: StackNextSpanInput[] = []
  const queries: StackNextDatabaseQueryInput[] = []
  const errors: StackNextErrorInput[] = []

  // 1: slow request dominated by one database span.
  spans.push(requestSpan(1, '/api/slow', 'GET', 200, 840, 0))
  spans.push(childSpan(1, 1, 'db.query', 700, 20, 'database'))
  queries.push(query(1, 1, 'SELECT * FROM projects WHERE id = ?', 700, BASE + 20))

  // 2: N+1-shaped route — the same redacted shape repeated.
  spans.push(requestSpan(2, '/api/n-plus-one', 'GET', 200, 620, 1000))
  for (let index = 0; index < 12; index += 1) {
    const timestamp = BASE + 1020 + index * 40
    spans.push(childSpan(2, index + 1, 'db.query', 40, 20 + index * 40, 'database'))
    queries.push(query(2, index + 1, 'SELECT * FROM tasks WHERE project_id = ?', 40, timestamp))
  }

  // 3: repeated external HTTP calls.
  spans.push(requestSpan(3, '/api/repeated-fetch', 'GET', 200, 410, 2000))
  for (let index = 0; index < 6; index += 1) {
    spans.push(
      childSpan(3, index + 1, 'fetch GET http://127.0.0.1:4402/api/items', 55, 20 + index * 60, 'fetch'),
    )
  }

  // 4: error route.
  spans.push(requestSpan(4, '/api/error', 'GET', 500, 95, 3000))
  errors.push(error(4, 'Demo failure on /api/error', BASE + 3020))

  // 5: server error response without a correlated error record.
  spans.push(requestSpan(5, '/api/projects/1/tasks', 'GET', 503, 120, 4000))

  // 6: clean fast route for contrast.
  spans.push(requestSpan(6, '/api/projects', 'GET', 200, 35, 5000))

  return {
    version: 1,
    instance: {
      instanceId: 'demo-instance',
      serviceName: DEMO_SERVICE,
      projectName: DEMO_PROJECT_NAME,
      sdkVersion: DEMO_SDK,
      runtime: 'nodejs',
    },
    spans,
    errors,
    databaseQueries: queries,
  }
}
