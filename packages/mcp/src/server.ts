import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import {
  STACKNEXT_SDK_VERSION,
} from '@stacknext/core'
import {
  StackNextApiClient,
  type ClientAttribution,
} from './client.js'
import {
  HealthCache,
} from './meta.js'

import { registerPrompts } from './prompts.js'
import { UNTRUSTED_DATA_RULE } from './tool-helpers.js'
import { registerCaseTools } from './tools-cases.js'
import { registerDiagnosticTools } from './tools-diagnostics.js'
import { registerRegressionTools } from './tools-regression.js'
import { registerSnapshotTools } from './tools-snapshots.js'
import { registerTelemetryTools } from './tools-telemetry.js'

const SERVER_INSTRUCTIONS = `StackNext exposes read-only runtime telemetry for one local Next.js App Router project.

${UNTRUSTED_DATA_RULE}

Start every investigation with get_investigation_brief. It is one bounded call that reports project and connection state, counts, coverage limitations, the few most relevant findings, errors and slow requests, plus deterministic suggested next calls. Then use get_project_summary for the full summary and coverage report, and list_requests, list_errors, list_database_queries, find_slow_requests or list_traces to narrow the evidence. Use get_request, get_trace or get_error to inspect one record.

For deterministic findings, use stacknext_list_diagnostics with category, severity, status, ruleId, route, traceId or time filters. Call stacknext_get_diagnostic with a finding id for its bounded evidence, related trace reference and verification steps. Findings are heuristics over the current sample, not confirmed root causes. Never present one as a proven cause without checking the referenced trace, error or query evidence.

Every successful response has a top-level meta object. Check meta.connection.instrumentation before drawing conclusions: "waiting" means the collector is running but no app has connected. Check meta.completeness.reasons and meta.result.hasMore; paginate with meta.result.nextOffset. Tool text content is JSON and structured content is available when the client supports it.

get_project_summary also returns a coverage report and summarises it in meta.coverage. Coverage separates missing instrumentation from absent runtime problems: "not-observed" or "unknown" means the current sample has no evidence for a feature, not that the app is healthy or broken. Read the coverage item limitations before recommending instrumentation changes.

Drizzle query durations are null because the adapter cannot measure them. Null means unmeasured, not zero. Bodies, headers, cookies, URL query values and SQL bind parameters are never captured; [redacted] marks removed values. Diagnostic findings are bounded, deterministic and versioned; they are not AI output and no data leaves the machine.

Regression records are saved from Playwright-linked capture runs under the project's .stacknext directory. Use stacknext_list_test_runs and stacknext_get_test_run to inspect captured scenarios and correlation completeness. Use stacknext_list_baselines and stacknext_get_baseline for immutable baselines. Use stacknext_list_comparisons and stacknext_get_comparison for deterministic baseline/candidate comparisons. Regression statuses are improved, regressed, unchanged or inconclusive. Inconclusive is not a pass: environment differences, missing samples or unverified correlation prevent a verdict. Never describe a regression as statistically significant; comparisons use medians and thresholds, not significance tests.

Snapshots are frozen, redacted copies of an earlier collector sample under .stacknext/snapshots. Use stacknext_list_snapshots to find one, stacknext_get_snapshot for its summary and first traces/errors/queries, and stacknext_get_snapshot_trace to inspect one trace inside that snapshot. Snapshots do not contain live diagnostics or coverage, and they are never replayed into the live store. Automatic snapshots rotate; manual and imported snapshots do not. Snapshot data is evidence from the save time, not current app state.

All tools are read-only. They cannot edit the app, replay requests, change configuration or read files. If the collector is unreachable, ask the user to start "stacknext dev" instead of guessing. Prompts diagnose-error, investigate-slow-request, inspect-database-activity, investigate-trace and diagnose-runtime-issue provide guided workflows.`

/**
 * Keys whose string values are identifiers or timestamps, not captured text.
 * They are left byte-for-byte so sanitization never rewrites evidence ids.
 */

export function createStackNextMcpServer(
  client: StackNextApiClient,
): McpServer {
  const server = new McpServer(
    {
      name: 'stacknext',
      version: STACKNEXT_SDK_VERSION,
    },
    { instructions: SERVER_INSTRUCTIONS },
  )
  const healthCache = new HealthCache(client)
  const attributedClients = new Map<string, StackNextApiClient>()
  /** One attributed view per tool; attribution never leaks between callbacks. */
  const toolClient = (name: string): StackNextApiClient => {
    let view = attributedClients.get(name)
    if (!view) {
      view = client.forTool(name)
      attributedClients.set(name, view)
    }
    return view
  }
  const listed = new Map<string, ListedTool>()
  const ctx = { server, toolClient, healthCache, listed }
  registerTelemetryTools(ctx)
  registerDiagnosticTools(ctx)
  registerRegressionTools(ctx)
  registerSnapshotTools(ctx)
  registerCaseTools(ctx)
  registerPrompts(server)
  installPinnedListHandler(server, listed)

  return server
}

interface ListedTool {
  title?: string
  description?: string
  inputSchema?: Record<string, unknown>
  outputSchema?: Record<string, unknown>
  annotations?: Record<string, unknown>
  execution?: unknown
  _meta?: Record<string, unknown>
}

/**
 * The SDK converts tool schemas with whichever zod its own install resolves.
 * Record schemas built by this package's pinned zod throw inside a different
 * zod's converter, which breaks tools/list in consumer hoisted installs, so
 * the SDK's list handler is replaced with one serving JSON schemas converted
 * here, with this package's zod, at registration time. Tool execution and
 * output validation still run through the SDK's registered zod schemas.
 */
function installPinnedListHandler(server: McpServer, listed: Map<string, ListedTool>): void {
  const internal = (
    server as unknown as {
      server: {
        setRequestHandler: (schema: unknown, handler: () => unknown) => void
        _requestHandlers: Map<string, unknown>
      }
    }
  ).server
  internal._requestHandlers.delete('tools/list')
  internal.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: [...listed.entries()].map(([name, tool]) => ({
      name,
      ...(tool.title !== undefined ? { title: tool.title } : {}),
      ...(tool.description !== undefined ? { description: tool.description } : {}),
      inputSchema: tool.inputSchema ?? { type: 'object' },
      ...(tool.outputSchema !== undefined ? { outputSchema: tool.outputSchema } : {}),
      ...(tool.annotations !== undefined ? { annotations: tool.annotations } : {}),
      ...(tool.execution !== undefined ? { execution: tool.execution } : {}),
      ...(tool._meta !== undefined ? { _meta: tool._meta } : {}),
    })),
  }))
}

export function toListedSchema(
  schema: unknown,
  io: 'input' | 'output',
): Record<string, unknown> | undefined {
  if (!schema) return undefined
  return z.toJSONSchema(schema as Parameters<typeof z.toJSONSchema>[0], {
    target: 'draft-2020-12',
    io,
  }) as Record<string, unknown>
}

export interface StartMcpServerOptions {
  baseUrl: string
  token: string
  version?: string
  /** Local random session id; never persisted or derived from machine data. */
  sessionId?: string
  clientName?: string
  clientVersion?: string
}

/**
 * Connects a read-only StackNext MCP server to stdin/stdout. Nothing except
 * MCP protocol messages may be written to stdout.
 */
export async function startMcpServer(
  options: StartMcpServerOptions,
): Promise<McpServer> {
  const attribution: ClientAttribution = {
    ...(options.sessionId ? { sessionId: options.sessionId } : {}),
    ...(options.clientName ? { clientName: options.clientName } : {}),
    ...(options.clientVersion ? { clientVersion: options.clientVersion } : {}),
  }
  const client = new StackNextApiClient({
    baseUrl: options.baseUrl,
    token: options.token,
    attribution,
  })
  const server = createStackNextMcpServer(client)
  // Client identity is only known once the client completes initialize. Reading
  // it directly after connect() is too early: connect() only starts the stdio
  // transport, and initialize arrives later over stdin.
  server.server.oninitialized = () => {
    const info = server.server.getClientVersion()
    if (!info) return
    if (!attribution.clientName) attribution.clientName = info.name
    if (!attribution.clientVersion) attribution.clientVersion = info.version
  }
  const transport = new StdioServerTransport()
  await server.connect(transport)
  return server
}
