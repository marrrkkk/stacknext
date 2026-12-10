import { z } from 'zod'
import {
  type ErrorDetailResponse,
  type ErrorListResponse,
  type OverviewResponse,
} from '@stacknext/core'
import {
  buildMeta,
  withoutStack,
} from './meta.js'
import {
  databaseOutputSchema,
  errorDetailOutputSchema,
  errorsOutputSchema,
  investigationBriefOutputSchema,
  overviewOutputSchema,
  requestsOutputSchema,
  traceDetailOutputSchema,
  tracesOutputSchema,
} from './schemas.js'

import type { ToolRegistrationContext } from './tool-context.js'
import {
  traceIdSchema,
  limitSchema,
  offsetSchema,
  minDurationSchema,
  readOnly,
  textAndStructured,
  safely,
  rangeOf,
  traceRangeOf,
  detailNotes,
  detailReasons,
  coverageMetaOf,
  coverageNotes,
  pageMeta,
} from './tool-helpers.js'
import { toListedSchema } from './server.js'

export function registerTelemetryTools(ctx: ToolRegistrationContext): void {
  const { server, toolClient, healthCache, listed } = ctx

  server.registerTool(
    'get_project_summary',
    {
      title: 'Get project summary',
      description:
        'Start here. Returns the StackNext project name, connection state, request/error/database counts, latency summary, recent errors and instrumentation coverage. Check meta.connection, meta.coverage and meta.completeness before investigating further; coverage separates missing instrumentation from absent runtime problems.',
      inputSchema: {},
      outputSchema: overviewOutputSchema,
      annotations: readOnly,
    },
    () =>
      safely(async () => {
        const data: OverviewResponse = await toolClient('get_project_summary').overview()
        healthCache.seed(data.health)
        const hadStacks = data.summary.recentErrors.some((error) => error.stack)
        const summary = {
          ...data.summary,
          recentErrors: data.summary.recentErrors.map(withoutStack),
        }
        const notes = [
          ...(hadStacks
            ? [
                'Recent error stacks are omitted from the summary. Call get_error for a full redacted stack.',
              ]
            : []),
          ...coverageNotes(data.coverage),
        ]
        const meta = buildMeta({
          tool: 'get_project_summary',
          health: data.health,
          project: data.health.projectName,
          firstEventTime: summary.firstEventTime,
          lastEventTime: summary.lastEventTime,
          found: summary.totalRequests,
          returned: summary.totalRequests,
          notes,
          coverage: coverageMetaOf(data.coverage),
        })
        return textAndStructured({ ...data, summary, meta })
      }),
  )
  listed.set('get_project_summary', {
    title: 'Get project summary',
    description: 'Start here. Returns the StackNext project name, connection state, request/error/database counts, latency summary, recent errors and instrumentation coverage. Check meta.connection, meta.coverage and meta.completeness before investigating further; coverage separates missing instrumentation from absent runtime problems.',
    inputSchema: { type: 'object' },
    outputSchema: toListedSchema(overviewOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'get_investigation_brief',
    {
      title: 'Get investigation brief',
      description:
        'Recommended first call. One bounded read returns project and connection state, counts, coverage limitations, up to three findings, three recent errors, three slowest requests and deterministic suggested next calls. No stacks, SQL, bodies or raw telemetry text. Check meta.completeness, meta.trust and meta.revision before continuing.',
      inputSchema: {},
      outputSchema: investigationBriefOutputSchema,
      annotations: readOnly,
    },
    () =>
      safely(async () => {
        const overview: OverviewResponse = await toolClient('get_investigation_brief').overview()
        healthCache.seed(overview.health)
        const [findingPage, errorPage, requestPage] = await Promise.all([
          toolClient('get_investigation_brief').listDiagnostics({ limit: 3 }),
          toolClient('get_investigation_brief').listErrors({ limit: 3 }),
          toolClient('get_investigation_brief').listRequests({ limit: 3, sort: 'slowest' }),
        ])
        const health = overview.health
        const coverage = overview.coverage
        const notes: string[] = [
          'This brief is capped at three findings, three errors and three slow requests. Use the paginated list tools for the full sample.',
        ]
        if (findingPage.total === 0) {
          notes.push(
            'No diagnostic findings are present in the current sample; absence is not proof that the app is healthy.',
          )
        }
        if (errorPage.total === 0) notes.push('No errors are present in the current sample.')
        if (requestPage.total === 0) notes.push('No requests are present in the current sample.')
        if (!coverage) {
          notes.push(
            'Instrumentation coverage is unavailable, so feature status is unknown rather than healthy or broken.',
          )
        } else {
          notes.push(...coverageNotes(coverage).slice(0, 2))
        }

        const diagnostics = findingPage.items.slice(0, 3).map((item) => ({
          id: item.id,
          ruleId: item.ruleId,
          status: item.status,
          severity: item.severity,
          title: item.title,
        }))
        const errors = errorPage.items.slice(0, 3).map((item) => ({
          id: item.id,
          name: item.name,
          route: item.route ?? null,
          timestamp: item.timestamp,
          fingerprint: item.fingerprint,
        }))
        const slowRequests = requestPage.items.slice(0, 3).map((item) => ({
          traceId: item.traceId,
          route: item.route,
          durationMs: item.durationMs,
          statusCode: item.statusCode,
        }))

        const sharedBrief = overview.diagnosticOverview?.brief
        const brief = sharedBrief
          ? {
              totalFindings: sharedBrief.totalFindings,
              limit: sharedBrief.limit,
              deduplicated: sharedBrief.deduplicated,
              truncated: sharedBrief.truncated,
              items: sharedBrief.items.map((item) => ({
                rank: item.rank,
                id: item.id,
                ruleId: item.ruleId,
                severity: item.severity,
                status: item.status,
                route: item.action.route,
                nextLook: {
                  view: item.action.suggestedView,
                  route: item.action.route,
                  method: item.action.method,
                  traceId: item.action.traceId,
                  queryFingerprint: item.action.queryFingerprint,
                  count: item.action.count,
                  totalMs: item.action.totalMs,
                },
              })),
            }
          : undefined

        const suggestedCalls: Array<{
          tool: string
          args: Record<string, string | number>
          reason: string
        }> = []
        if (health && !health.connected) {
          suggestedCalls.push({
            tool: 'get_project_summary',
            args: {},
            reason:
              'No app is connected; recheck connection state before drawing conclusions.',
          })
        }
        if (diagnostics.length > 0) {
          suggestedCalls.push({
            tool: 'stacknext_get_diagnostic',
            args: { diagnosticId: diagnostics[0]?.id ?? '' },
            reason: 'Inspect the top finding and its bounded evidence.',
          })
        }
        if (errors.length > 0) {
          suggestedCalls.push({
            tool: 'get_error',
            args: { errorId: errors[0]?.id ?? '' },
            reason: 'Read one recent error and its correlated trace.',
          })
        }
        if (slowRequests.length > 0) {
          suggestedCalls.push({
            tool: 'get_request',
            args: { traceId: slowRequests[0]?.traceId ?? '' },
            reason: 'Inspect the slowest request timeline.',
          })
        }
        if (suggestedCalls.length < 2) {
          suggestedCalls.push({
            tool: 'list_requests',
            args: { limit: 20 },
            reason: 'No focused evidence yet; list recent requests to choose one narrow question.',
          })
        }

        const meta = buildMeta({
          tool: 'get_investigation_brief',
          health,
          project: health?.projectName ?? null,
          firstEventTime: overview.summary.firstEventTime,
          lastEventTime: overview.summary.lastEventTime,
          found: overview.summary.totalRequests,
          returned: overview.summary.totalRequests,
          coverage: coverageMetaOf(coverage),
          notes,
        })
        return textAndStructured({
          project: health?.projectName ?? null,
          connection: {
            instrumentation: health
              ? health.connected
                ? 'connected'
                : 'waiting'
              : 'unknown',
            instances: health?.connections?.length ?? 0,
          },
          counts: {
            requests: health?.counts.requests ?? overview.summary.totalRequests,
            failedRequests:
              health?.counts.failedRequests ?? overview.summary.failedRequests,
            slowRequests: health?.counts.slowRequests ?? overview.summary.slowRequests,
            errors: health?.counts.errors ?? overview.summary.errorCount,
            databaseQueries:
              health?.counts.databaseQueries ?? overview.summary.databaseQueryCount,
          },
          coverage: {
            sample: {
              requests: coverage?.sample.requests ?? 0,
              spans: coverage?.sample.spans ?? 0,
              errors: coverage?.sample.errors ?? 0,
              databaseQueries: coverage?.sample.databaseQueries ?? 0,
            },
            statusCounts: coverage?.statusCounts ?? null,
            limitations: coverage?.limitations?.slice(0, 3) ?? [],
            notes: coverage?.notes?.slice(0, 3) ?? [],
          },
          diagnostics,
          errors,
          slowRequests,
          suggestedCalls: suggestedCalls.slice(0, 4),
          notes,
          ...(brief ? { brief } : {}),
          pinning: {
            count: health?.store.pinned ?? 0,
            limit: health?.store.limits.maxPinnedTraces ?? 0,
          },
          meta,
        })
      }),
  )
  listed.set('get_investigation_brief', {
    title: 'Get investigation brief',
    description: 'Recommended first call. One bounded read returns project and connection state, counts, coverage limitations, up to three findings, three recent errors, three slowest requests and deterministic suggested next calls. No stacks, SQL, bodies or raw telemetry text. Check meta.completeness, meta.trust and meta.revision before continuing.',
    inputSchema: { type: 'object' },
    outputSchema: toListedSchema(investigationBriefOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'list_requests',
    {
      title: 'List requests',
      description:
        'Lists recent HTTP requests with route, status, duration, span/error/query counts and trace id. Filter by text, method, status class, slow-only or minimum duration; sort by recent, oldest or slowest. Use get_request with a traceId for the timeline.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
        q: z.string().max(200).optional(),
        method: z.string().max(32).optional(),
        status: z.enum(['2xx', '3xx', '4xx', '5xx', 'none']).optional(),
        slow: z.boolean().optional(),
        minDurationMs: minDurationSchema,
        sort: z.enum(['recent', 'oldest', 'slowest']).optional(),
      },
      outputSchema: requestsOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page = await toolClient('list_requests').listRequests({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
          ...(args.q !== undefined ? { q: args.q } : {}),
          ...(args.method !== undefined ? { method: args.method } : {}),
          ...(args.status !== undefined ? { status: args.status } : {}),
          ...(args.slow !== undefined ? { slow: args.slow } : {}),
          ...(args.minDurationMs !== undefined
            ? { minDuration: args.minDurationMs }
            : {}),
          ...(args.sort !== undefined ? { sort: args.sort } : {}),
        })
        const health = await healthCache.get()
        const range = rangeOf(page.items)
        const meta = pageMeta(
          'list_requests',
          health,
          page,
          range.first,
          range.last,
        )
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('list_requests', {
    title: 'List requests',
    description: 'Lists recent HTTP requests with route, status, duration, span/error/query counts and trace id. Filter by text, method, status class, slow-only or minimum duration; sort by recent, oldest or slowest. Use get_request with a traceId for the timeline.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
        q: z.string().max(200).optional(),
        method: z.string().max(32).optional(),
        status: z.enum(['2xx', '3xx', '4xx', '5xx', 'none']).optional(),
        slow: z.boolean().optional(),
        minDurationMs: minDurationSchema,
        sort: z.enum(['recent', 'oldest', 'slowest']).optional(),
      }), 'input'),
    outputSchema: toListedSchema(requestsOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'get_request',
    {
      title: 'Get request',
      description:
        'Returns one request trace by 32-character trace id: request summary, every captured span in the timeline, correlated errors and database queries. Compatibility alias for get_trace; use missingParentSpanIds and meta.completeness to judge whether the timeline is complete.',
      inputSchema: {
        traceId: traceIdSchema,
      },
      outputSchema: traceDetailOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const detail = await toolClient('get_request').getTrace(args.traceId)
          const health = await healthCache.get()
          const meta = buildMeta({
            tool: 'get_request',
            health,
            firstEventTime: detail.startTime,
            lastEventTime: detail.endTime,
            found: 1,
            returned: 1,
            identifiers: { traceId: args.traceId },
            reasons: detailReasons(detail),
            notes: detailNotes(detail),
          })
          return textAndStructured({ ...detail, meta })
        },
        {
          404: `No request with trace id "${args.traceId}" was found in the collector's current retention window. Call list_requests to find a recent trace id.`,
          400: 'Trace ids must be 32 hexadecimal characters.',
        },
      ),
  )
  listed.set('get_request', {
    title: 'Get request',
    description: 'Returns one request trace by 32-character trace id: request summary, every captured span in the timeline, correlated errors and database queries. Compatibility alias for get_trace; use missingParentSpanIds and meta.completeness to judge whether the timeline is complete.',
    inputSchema: toListedSchema(z.object({
        traceId: traceIdSchema,
      }), 'input'),
    outputSchema: toListedSchema(traceDetailOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'list_traces',
    {
      title: 'List traces',
      description:
        'Lists traces with root span, service, duration, span/error/query counts and an optional request summary. Newest first unless sorted otherwise. Use get_trace for the full span tree.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
        q: z.string().max(200).optional(),
        sort: z.enum(['recent', 'oldest', 'slowest']).optional(),
      },
      outputSchema: tracesOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page = await toolClient('list_traces').listTraces({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
          ...(args.q !== undefined ? { q: args.q } : {}),
          ...(args.sort !== undefined ? { sort: args.sort } : {}),
        })
        const health = await healthCache.get()
        const range = traceRangeOf(page.items)
        const meta = pageMeta(
          'list_traces',
          health,
          page,
          range.first,
          range.last,
        )
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('list_traces', {
    title: 'List traces',
    description: 'Lists traces with root span, service, duration, span/error/query counts and an optional request summary. Newest first unless sorted otherwise. Use get_trace for the full span tree.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
        q: z.string().max(200).optional(),
        sort: z.enum(['recent', 'oldest', 'slowest']).optional(),
      }), 'input'),
    outputSchema: toListedSchema(tracesOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'get_trace',
    {
      title: 'Get trace',
      description:
        'Returns the full span tree for a 32-character trace id, including correlated errors and database queries. This is the canonical trace detail; get_request is a compatibility alias for the same data.',
      inputSchema: {
        traceId: traceIdSchema,
      },
      outputSchema: traceDetailOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const detail = await toolClient('get_trace').getTrace(args.traceId)
          const health = await healthCache.get()
          const references = detail.diagnostics ?? []
          const notes = [...detailNotes(detail)]
          if (references.length > 0) {
            notes.push(
              `${references.length} diagnostic finding(s) reference this trace. Call stacknext_get_diagnostic for an id, for example ${references
                .slice(0, 3)
                .map((reference) => reference.id)
                .join(', ')}.`,
            )
          }
          const meta = buildMeta({
            tool: 'get_trace',
            health,
            firstEventTime: detail.startTime,
            lastEventTime: detail.endTime,
            found: 1,
            returned: 1,
            identifiers: { traceId: args.traceId },
            reasons: detailReasons(detail),
            notes,
          })
          return textAndStructured({ ...detail, meta })
        },
        {
          404: `No trace with id "${args.traceId}" was found in the collector's current retention window. Call list_traces or list_requests to find a recent id.`,
          400: 'Trace ids must be 32 hexadecimal characters.',
        },
      ),
  )
  listed.set('get_trace', {
    title: 'Get trace',
    description: 'Returns the full span tree for a 32-character trace id, including correlated errors and database queries. This is the canonical trace detail; get_request is a compatibility alias for the same data.',
    inputSchema: toListedSchema(z.object({
        traceId: traceIdSchema,
      }), 'input'),
    outputSchema: toListedSchema(traceDetailOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'list_errors',
    {
      title: 'List errors',
      description:
        'Lists captured server errors with fingerprint groups, route, name, message and trace correlation. Stacks are omitted by default; set includeStack=true or call get_error for one full redacted stack.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
        q: z.string().max(200).optional(),
        route: z.string().max(2_000).optional(),
        name: z.string().max(200).optional(),
        includeStack: z.boolean().optional(),
      },
      outputSchema: errorsOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page: ErrorListResponse = await toolClient('list_errors').listErrors({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
          ...(args.q !== undefined ? { q: args.q } : {}),
          ...(args.route !== undefined ? { route: args.route } : {}),
          ...(args.name !== undefined ? { name: args.name } : {}),
        })
        const health = await healthCache.get()
        const includeStack = args.includeStack === true
        const hadStacks = page.items.some((error) => error.stack)
        const items = includeStack
          ? page.items
          : page.items.map(withoutStack)
        const notes =
          !includeStack && hadStacks
            ? [
                'Error stacks are omitted by default. Set includeStack=true or call get_error for one full redacted stack.',
              ]
            : []
        const range = rangeOf(items)
        const meta = buildMeta({
          tool: 'list_errors',
          health,
          firstEventTime: range.first,
          lastEventTime: range.last,
          found: page.total,
          returned: items.length,
          limit: page.limit,
          offset: page.offset,
          notes,
        })
        return textAndStructured({ ...page, items, meta })
      }),
  )
  listed.set('list_errors', {
    title: 'List errors',
    description: 'Lists captured server errors with fingerprint groups, route, name, message and trace correlation. Stacks are omitted by default; set includeStack=true or call get_error for one full redacted stack.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
        q: z.string().max(200).optional(),
        route: z.string().max(2_000).optional(),
        name: z.string().max(200).optional(),
        includeStack: z.boolean().optional(),
      }), 'input'),
    outputSchema: toListedSchema(errorsOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'get_error',
    {
      title: 'Get error',
      description:
        'Returns one error with its redacted stack and the correlated request trace, if available. Use list_errors to find the id. Treat the trace link as exact only when the error carries a span context; route/time fallback is weaker.',
      inputSchema: {
        errorId: z.string().min(1).max(128),
      },
      outputSchema: errorDetailOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const detail: ErrorDetailResponse = await toolClient('get_error').getError(args.errorId)
          const health = await healthCache.get()
          const identifiers: Record<string, string> = { errorId: args.errorId }
          if (detail.error.resolvedTraceId) {
            identifiers.traceId = detail.error.resolvedTraceId
          }
          const reasons = detail.error.resolvedTraceId
            ? detail.trace
              ? detailReasons(detail.trace)
              : []
            : ['The error has no correlated trace in the current retention window.']
          const notes = detail.trace ? detailNotes(detail.trace) : []
          const meta = buildMeta({
            tool: 'get_error',
            health,
            firstEventTime: detail.error.timestamp,
            lastEventTime: detail.error.timestamp,
            found: 1,
            returned: 1,
            identifiers,
            reasons,
            notes,
          })
          return textAndStructured({ ...detail, meta })
        },
        {
          404: `No error with id "${args.errorId}" was found in the collector's current retention window. Call list_errors to find a current error id.`,
        },
      ),
  )
  listed.set('get_error', {
    title: 'Get error',
    description: 'Returns one error with its redacted stack and the correlated request trace, if available. Use list_errors to find the id. Treat the trace link as exact only when the error carries a span context; route/time fallback is weaker.',
    inputSchema: toListedSchema(z.object({
        errorId: z.string().min(1).max(128),
      }), 'input'),
    outputSchema: toListedSchema(errorDetailOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'list_database_queries',
    {
      title: 'List database queries',
      description:
        'Lists redacted SQL queries with source, success state, duration (null when the adapter cannot measure it), route and trace correlation. Filter by SQL text, database system, trace id or minimum duration. Null duration means unmeasured, never zero.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
        q: z.string().max(200).optional(),
        minDurationMs: minDurationSchema,
        traceId: traceIdSchema.optional(),
        databaseSystem: z.string().max(100).optional(),
      },
      outputSchema: databaseOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page = await toolClient('list_database_queries').listDatabaseQueries({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
          ...(args.q !== undefined ? { q: args.q } : {}),
          ...(args.minDurationMs !== undefined
            ? { minDuration: args.minDurationMs }
            : {}),
          ...(args.traceId !== undefined ? { traceId: args.traceId } : {}),
          ...(args.databaseSystem !== undefined
            ? { databaseSystem: args.databaseSystem }
            : {}),
        })
        const health = await healthCache.get()
        const range = rangeOf(page.items)
        const notes = page.items.some((query) => query.durationMs === null)
          ? [
              'Some query durations are null because the adapter cannot measure them. Null means unmeasured, not zero.',
            ]
          : []
        const meta = pageMeta(
          'list_database_queries',
          health,
          page,
          range.first,
          range.last,
          notes,
        )
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('list_database_queries', {
    title: 'List database queries',
    description: 'Lists redacted SQL queries with source, success state, duration (null when the adapter cannot measure it), route and trace correlation. Filter by SQL text, database system, trace id or minimum duration. Null duration means unmeasured, never zero.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
        q: z.string().max(200).optional(),
        minDurationMs: minDurationSchema,
        traceId: traceIdSchema.optional(),
        databaseSystem: z.string().max(100).optional(),
      }), 'input'),
    outputSchema: toListedSchema(databaseOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'find_slow_requests',
    {
      title: 'Find slow requests',
      description:
        'Finds the slowest requests at or above a duration threshold (default 500 ms), sorted slowest first. Use get_request on a result to see which spans or queries consumed the time.',
      inputSchema: {
        minDurationMs: minDurationSchema,
        limit: limitSchema,
      },
      outputSchema: requestsOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page = await toolClient('find_slow_requests').findSlowRequests({
          ...(args.minDurationMs !== undefined
            ? { minDurationMs: args.minDurationMs }
            : {}),
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
        })
        const health = await healthCache.get()
        const range = rangeOf(page.items)
        const meta = pageMeta(
          'find_slow_requests',
          health,
          page,
          range.first,
          range.last,
        )
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('find_slow_requests', {
    title: 'Find slow requests',
    description: 'Finds the slowest requests at or above a duration threshold (default 500 ms), sorted slowest first. Use get_request on a result to see which spans or queries consumed the time.',
    inputSchema: toListedSchema(z.object({
        minDurationMs: minDurationSchema,
        limit: limitSchema,
      }), 'input'),
    outputSchema: toListedSchema(requestsOutputSchema, 'output'),
    annotations: readOnly,
  })
}
