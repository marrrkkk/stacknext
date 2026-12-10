import { z } from 'zod'
import {
  DIAGNOSTIC_RULE_IDS,
  type DiagnosticDetailResponse,
  type DiagnosticListResponse,
} from '@stacknext/core'
import {
  buildMeta,
} from './meta.js'
import {
  diagnosticDetailOutputSchema,
  diagnosticsOutputSchema,
} from './schemas.js'

import type { ToolRegistrationContext } from './tool-context.js'
import {
  traceIdSchema,
  limitSchema,
  offsetSchema,
  readOnly,
  textAndStructured,
  safely,
} from './tool-helpers.js'
import { toListedSchema } from './server.js'

export function registerDiagnosticTools(ctx: ToolRegistrationContext): void {
  const { server, toolClient, healthCache, listed } = ctx

  server.registerTool(
    'stacknext_list_diagnostics',
    {
      title: 'List StackNext diagnostics',
      description:
        'Lists deterministic, evidence-backed diagnostic findings for the current retention window. Filter by category, severity, status, rule, route, trace id or time. Findings are possible explanations, not confirmed root causes; call stacknext_get_diagnostic for one finding and its bounded evidence.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
        category: z
          .enum(['database', 'http', 'performance', 'errors', 'runtime'])
          .optional(),
        severity: z.enum(['info', 'warning', 'error']).optional(),
        status: z.enum(['observed', 'possible', 'insufficient-evidence']).optional(),
        ruleId: z.enum(DIAGNOSTIC_RULE_IDS).optional(),
        route: z.string().max(2_000).optional(),
        traceId: traceIdSchema.optional(),
        since: z.number().int().min(0).optional(),
        until: z.number().int().min(0).optional(),
        q: z.string().max(200).optional(),
      },
      outputSchema: diagnosticsOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page: DiagnosticListResponse = await toolClient('stacknext_list_diagnostics').listDiagnostics({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
          ...(args.category !== undefined ? { category: args.category } : {}),
          ...(args.severity !== undefined ? { severity: args.severity } : {}),
          ...(args.status !== undefined ? { status: args.status } : {}),
          ...(args.ruleId !== undefined ? { ruleId: args.ruleId } : {}),
          ...(args.route !== undefined ? { route: args.route } : {}),
          ...(args.traceId !== undefined ? { traceId: args.traceId } : {}),
          ...(args.since !== undefined ? { since: args.since } : {}),
          ...(args.until !== undefined ? { until: args.until } : {}),
          ...(args.q !== undefined ? { q: args.q } : {}),
        })
        const health = await healthCache.get()
        const meta = buildMeta({
          tool: 'stacknext_list_diagnostics',
          health,
          firstEventTime: page.sample.firstEventTime,
          lastEventTime: page.sample.lastEventTime,
          found: page.total,
          returned: page.items.length,
          limit: page.limit,
          offset: page.offset,
          notes: [
            'Findings are deterministic heuristics over the current sample, not confirmed root causes. Verify each one against its evidence before recommending a fix.',
            ...page.notes,
          ],
        })
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('stacknext_list_diagnostics', {
    title: 'List StackNext diagnostics',
    description: 'Lists deterministic, evidence-backed diagnostic findings for the current retention window. Filter by category, severity, status, rule, route, trace id or time. Findings are possible explanations, not confirmed root causes; call stacknext_get_diagnostic for one finding and its bounded evidence.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
        category: z
          .enum(['database', 'http', 'performance', 'errors', 'runtime'])
          .optional(),
        severity: z.enum(['info', 'warning', 'error']).optional(),
        status: z.enum(['observed', 'possible', 'insufficient-evidence']).optional(),
        ruleId: z.enum(DIAGNOSTIC_RULE_IDS).optional(),
        route: z.string().max(2_000).optional(),
        traceId: traceIdSchema.optional(),
        since: z.number().int().min(0).optional(),
        until: z.number().int().min(0).optional(),
        q: z.string().max(200).optional(),
      }), 'input'),
    outputSchema: toListedSchema(diagnosticsOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'stacknext_get_diagnostic',
    {
      title: 'Get StackNext diagnostic',
      description:
        'Returns one diagnostic finding with bounded evidence, verification steps, limitations and a related trace reference. Use stacknext_list_diagnostics to find an id. Do not treat the finding as a root cause without checking the referenced spans, queries or errors.',
      inputSchema: {
        diagnosticId: z
          .string()
          .regex(
            /^diag-[0-9a-f]{8}-[0-9a-f]{8}$/,
            'diagnosticId must look like diag-xxxxxxxx-xxxxxxxx',
          ),
      },
      outputSchema: diagnosticDetailOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const detail: DiagnosticDetailResponse = await toolClient('stacknext_get_diagnostic').getDiagnostic(
            args.diagnosticId,
          )
          const health = await healthCache.get()
          const finding = {
            ...detail.finding,
            evidence: {
              ...detail.finding.evidence,
              spans: detail.finding.evidence.spans.slice(0, 5),
              queries: detail.finding.evidence.queries.slice(0, 5),
              errors: detail.finding.evidence.errors.slice(0, 5),
            },
          }
          const trace = detail.trace
            ? {
                ...detail.trace,
                spans: detail.trace.spans.slice(0, 20),
                errors: detail.trace.errors.slice(0, 5),
                databaseQueries: detail.trace.databaseQueries.slice(0, 10),
              }
            : null
          const notes = [
            'Findings are deterministic heuristics over the current sample, not confirmed root causes.',
            ...(detail.finding.evidence.spans.length > 5 ||
            detail.finding.evidence.queries.length > 5 ||
            detail.finding.evidence.errors.length > 5
              ? ['Finding evidence is bounded; counts in the finding describe the full group.']
              : []),
            ...(detail.trace &&
            (detail.trace.spans.length > 20 ||
              detail.trace.errors.length > 5 ||
              detail.trace.databaseQueries.length > 10)
              ? [
                  'Related trace evidence is bounded. Use get_trace for the complete span tree.',
                ]
              : []),
            ...detail.finding.limitations.slice(0, 3),
          ]
          const identifiers: Record<string, string> = {
            diagnosticId: detail.finding.id,
          }
          if (trace) identifiers.traceId = trace.traceId
          const meta = buildMeta({
            tool: 'stacknext_get_diagnostic',
            health,
            firstEventTime: finding.firstSeen,
            lastEventTime: finding.lastSeen,
            found: 1,
            returned: 1,
            identifiers,
            reasons: trace
              ? []
              : ['This finding has no related trace in the current retention window.'],
            notes,
          })
          return textAndStructured({ ...detail, finding, trace, meta })
        },
        {
          404: `No diagnostic with id "${args.diagnosticId}" was found in the current retention window. Call stacknext_list_diagnostics to find a current id.`,
          400: 'Diagnostic ids look like diag-xxxxxxxx-xxxxxxxx.',
        },
      ),
  )
  listed.set('stacknext_get_diagnostic', {
    title: 'Get StackNext diagnostic',
    description: 'Returns one diagnostic finding with bounded evidence, verification steps, limitations and a related trace reference. Use stacknext_list_diagnostics to find an id. Do not treat the finding as a root cause without checking the referenced spans, queries or errors.',
    inputSchema: toListedSchema(z.object({
        diagnosticId: z
          .string()
          .regex(
            /^diag-[0-9a-f]{8}-[0-9a-f]{8}$/,
            'diagnosticId must look like diag-xxxxxxxx-xxxxxxxx',
          ),
      }), 'input'),
    outputSchema: toListedSchema(diagnosticDetailOutputSchema, 'output'),
    annotations: readOnly,
  })
}
