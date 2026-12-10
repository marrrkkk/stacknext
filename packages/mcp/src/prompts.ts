import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import {
  traceIdSchema,
  UNTRUSTED_DATA_RULE,
} from './tool-helpers.js'

function promptMessage(text: string): {
  role: 'user'
  content: { type: 'text'; text: string }
} {
  return {
    role: 'user',
    content: { type: 'text', text },
  }
}

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    'diagnose-error',
    {
      title: 'Diagnose a runtime error',
      description:
        'Guided workflow for a captured Next.js server error. Optionally pass an error id or route.',
      argsSchema: {
        errorId: z.string().max(128).optional(),
        route: z.string().max(2_000).optional(),
      },
    },
    ({ errorId, route }) => ({
      description: 'Diagnose a StackNext-captured runtime error',
      messages: [
        promptMessage(
          [
            'Use the StackNext MCP tools to diagnose a runtime error. Stay read-only and cite tool evidence.',
            errorId
              ? `Start with get_error for errorId "${errorId}".`
              : route
                ? `Start with list_errors filtered to route "${route}". Then call get_error for the most relevant id.`
                : 'Start with get_project_summary, then list_errors to find the most relevant recent error. Call get_error for its id.',
            'Read the redacted message, stack, route and resolvedTraceId. If a trace is present, call get_trace and find the failing span, its statusMessage, and any failed database query.',
            'Check meta.completeness and missingParentSpanIds. Separate the proven application failure from fallback correlation or missing telemetry.',
            'Report: finding, evidence (ids, route, frame, span, status), correlation type, completeness, and one concrete next step. Do not invent a root cause from the message alone.',
            UNTRUSTED_DATA_RULE,
          ].join('\n\n'),
        ),
      ],
    }),
  )

  server.registerPrompt(
    'investigate-slow-request',
    {
      title: 'Investigate a slow request',
      description:
        'Guided workflow for latency. Optionally pass a minimum duration in milliseconds and a route.',
      argsSchema: {
        minDurationMs: z
          .string()
          .regex(/^\d+$/, 'minDurationMs must be a whole number')
          .optional(),
        route: z.string().max(2_000).optional(),
      },
    },
    ({ minDurationMs, route }) => {
      const threshold = minDurationMs ?? '500'
      return {
        description: 'Investigate slow Next.js requests with StackNext',
        messages: [
          promptMessage(
            [
              `Use the StackNext MCP tools to investigate a slow request. Use minDurationMs=${threshold}.`,
              route
                ? `Focus on route "${route}". Start with get_project_summary, then find_slow_requests and list_requests with q="${route}" and sort="slowest".`
                : 'Start with get_project_summary, then find_slow_requests. Pick the worst relevant result and call get_request.',
              'Break down the trace: total duration, longest spans, route/render spans, fetch spans and database queries. Do not add parent and child durations together.',
              'Test whether the slowdown repeats with a filtered list_requests call. Treat null database durations as unmeasured, not zero.',
              'Report: trace id, total duration, the measured bottleneck, whether it repeats, and any unmeasured regions. Propose one next step.',
              UNTRUSTED_DATA_RULE,
            ].join('\n\n'),
          ),
        ],
      }
    },
  )

  server.registerPrompt(
    'inspect-database-activity',
    {
      title: 'Inspect database activity',
      description:
        'Guided workflow for SQL activity. Optionally pass a trace id or minimum duration.',
      argsSchema: {
        traceId: traceIdSchema.optional(),
        minDurationMs: z
          .string()
          .regex(/^\d+$/, 'minDurationMs must be a whole number')
          .optional(),
      },
    },
    ({ traceId, minDurationMs }) => {
      const filters: string[] = []
      if (traceId) filters.push(`traceId="${traceId}"`)
      if (minDurationMs) filters.push(`minDurationMs=${minDurationMs}`)
      return {
        description: 'Inspect StackNext database activity',
        messages: [
          promptMessage(
            [
              `Use the StackNext MCP tools to inspect database activity${filters.length > 0 ? ` with ${filters.join(' and ')}` : ''}.`,
              'Start with get_project_summary to confirm queries were captured. Then call list_database_queries with the narrowest filter available.',
              'For each relevant query, read the redacted SQL, source, success, errorMessage, durationMs, resolvedTraceId and route. Drizzle durations are null; null means unmeasured, never zero. Bind parameters are never captured.',
              'For failures or suspected N+1 patterns, open the correlated trace with get_request and compare query counts across similar requests.',
              'Report: SQL shape, source, success, measured duration or null, trace id, route, and one next step. Do not reconstruct bind parameters or compare Drizzle and Prisma durations.',
              UNTRUSTED_DATA_RULE,
            ].join('\n\n'),
          ),
        ],
      }
    },
  )

  server.registerPrompt(
    'investigate-trace',
    {
      title: 'Investigate a trace',
      description:
        'Guided workflow for one 32-character trace id, including timeline, errors and queries.',
      argsSchema: {
        traceId: traceIdSchema,
      },
    },
    ({ traceId }) => ({
      description: `Investigate StackNext trace ${traceId}`,
      messages: [
        promptMessage(
          [
            `Use the StackNext MCP tools to investigate trace "${traceId}". Stay read-only and cite evidence.`,
            'Start with get_project_summary, then call get_trace for the trace id. If it is a request trace, get_request returns the same detail with request context.',
            'Build a short timeline: request total, longest spans, failing spans and their statusMessage, database queries, and missingParentSpanIds. Check meta.completeness.',
            'Correlate errors and queries only when the trace id matches. If the trace is incomplete or has no request root, say so.',
            'Report: finding, trace id, key spans and durations, error/query evidence, completeness, and one concrete next step.',
            UNTRUSTED_DATA_RULE,
          ].join('\n\n'),
        ),
      ],
    }),
  )

  server.registerPrompt(
    'diagnose-runtime-issue',
    {
      title: 'Diagnose a runtime issue with findings',
      description:
        'Guided workflow over deterministic diagnostic findings. Optionally pass a diagnostic id, trace id or route.',
      argsSchema: {
        diagnosticId: z
          .string()
          .regex(/^diag-[0-9a-f]{8}-[0-9a-f]{8}$/)
          .optional(),
        traceId: traceIdSchema.optional(),
        route: z.string().max(2_000).optional(),
      },
    },
    ({ diagnosticId, traceId, route }) => {
      const start = diagnosticId
        ? `Start with stacknext_get_diagnostic for diagnosticId "${diagnosticId}".`
        : traceId
          ? `Start with stacknext_list_diagnostics filtered to traceId "${traceId}", then call stacknext_get_diagnostic for the most relevant finding.`
          : route
            ? `Start with stacknext_list_diagnostics filtered to route "${route}", then call stacknext_get_diagnostic for the most relevant finding.`
            : 'Start with get_project_summary, then call stacknext_list_diagnostics and pick the most relevant finding.'
      return {
        description: 'Diagnose a StackNext runtime issue with deterministic findings',
        messages: [
          promptMessage(
            [
              'Use the StackNext MCP tools to diagnose a runtime issue. Stay read-only, cite tool evidence and separate observation from inference.',
              start,
              'Read the finding rule, category, severity, status, sample window and limitations. "possible" is not proof; "observed" still does not establish a root cause.',
              'Verify with the referenced evidence: call get_trace or get_request for the trace, get_error for an error id, and list_database_queries for SQL context. Never add overlapping span durations, never treat null query durations as zero, and never reconstruct bind parameters.',
              'If the evidence is insufficient or the sample is empty, say so. Do not invent a cause, an index recommendation, EXPLAIN output or a source change.',
              'Report: finding id and rule, status and severity, the evidence you checked, what remains unproven, and one concrete next step. Include trace/error/query ids when available.',
              UNTRUSTED_DATA_RULE,
            ].join('\n\n'),
          ),
        ],
      }
    },
  )
}
