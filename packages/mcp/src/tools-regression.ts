import type { Baseline, Comparison, TestRun } from '@stacknext/regression'
import {
  buildMeta,
} from './meta.js'
import {
  baselineOutputSchema,
  baselinesOutputSchema,
  comparisonOutputSchema,
  comparisonsOutputSchema,
  testRunOutputSchema,
  testRunsOutputSchema,
} from './schemas.js'

import type { ToolRegistrationContext } from './tool-context.js'
import {
  runIdSchema,
  baselineIdSchema,
  comparisonIdSchema,
  limitSchema,
  offsetSchema,
  readOnly,
  textAndStructured,
  safely,
} from './tool-helpers.js'
import { z } from 'zod'
import { toListedSchema } from './server.js'

export function registerRegressionTools(ctx: ToolRegistrationContext): void {
  const { server, toolClient, healthCache, listed } = ctx

  server.registerTool(
    'stacknext_list_test_runs',
    {
      title: 'List StackNext test runs',
      description:
        'Lists saved Playwright-linked capture runs from the project .stacknext/runs directory. Each summary includes run status, sample and correlation counts, command timing and the captured environment. Use stacknext_get_test_run for scenarios and telemetry evidence. Incomplete correlation is reported, never hidden.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: testRunsOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page = await toolClient('stacknext_list_test_runs').listTestRuns({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
        })
        const health = await healthCache.get()
        const created = page.items.map((run) => run.createdAt)
        const meta = buildMeta({
          tool: 'stacknext_list_test_runs',
          health,
          firstEventTime: created.length > 0 ? Math.min(...created) : null,
          lastEventTime: created.length > 0 ? Math.max(...created) : null,
          found: page.total,
          returned: page.items.length,
          limit: page.limit,
          offset: page.offset,
          notes:
            page.items.some((run) => run.status !== 'completed')
              ? [
                  'Some runs are not completed. Their telemetry is incomplete and no regression verdict can be inferred from them.',
                ]
              : [],
        })
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('stacknext_list_test_runs', {
    title: 'List StackNext test runs',
    description: 'Lists saved Playwright-linked capture runs from the project .stacknext/runs directory. Each summary includes run status, sample and correlation counts, command timing and the captured environment. Use stacknext_get_test_run for scenarios and telemetry evidence. Incomplete correlation is reported, never hidden.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
      }), 'input'),
    outputSchema: toListedSchema(testRunsOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'stacknext_get_test_run',
    {
      title: 'Get StackNext test run',
      description:
        'Returns one saved capture run with its scenarios, samples, verified correlations, captured span/query/error evidence, findings, warnings and limitations. A scenario sample is verified only when the collector proves the injected request span is a parent of a server span. Use this evidence before comparing.',
      inputSchema: {
        runId: runIdSchema,
      },
      outputSchema: testRunOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const run: TestRun = await toolClient('stacknext_get_test_run').getTestRun(args.runId)
          const health = await healthCache.get()
          const reasons: string[] = []
          if (run.status !== 'completed') {
            reasons.push(
              `Run status is "${run.status}"; no regression verdict can be inferred from it.`,
            )
          }
          if (run.stats.incompleteSamples > 0) {
            reasons.push(
              `${run.stats.incompleteSamples} sample(s) have incomplete correlation evidence.`,
            )
          }
          if (run.stats.verifiedSamples === 0) {
            reasons.push('The run has no verified telemetry samples.')
          }
          const notes = [
            ...run.warnings,
            ...run.limitations.slice(0, 3),
            ...(run.collector.connected
              ? []
              : [
                  'The collector was not connected when this run was finalized; treat telemetry coverage as incomplete.',
                ]),
          ]
          const meta = buildMeta({
            tool: 'stacknext_get_test_run',
            health,
            firstEventTime: run.createdAt,
            lastEventTime: run.completedAt ?? run.createdAt,
            found: 1,
            returned: 1,
            identifiers: { runId: run.id },
            reasons,
            notes,
          })
          return textAndStructured({ ...run, meta })
        },
        {
          404: `No saved test run with id "${args.runId}" was found. Call stacknext_list_test_runs to find a current id.`,
          400: 'Run ids look like run-xxxxxxxxxxxxxxxx.',
        },
      ),
  )
  listed.set('stacknext_get_test_run', {
    title: 'Get StackNext test run',
    description: 'Returns one saved capture run with its scenarios, samples, verified correlations, captured span/query/error evidence, findings, warnings and limitations. A scenario sample is verified only when the collector proves the injected request span is a parent of a server span. Use this evidence before comparing.',
    inputSchema: toListedSchema(z.object({
        runId: runIdSchema,
      }), 'input'),
    outputSchema: toListedSchema(testRunOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'stacknext_list_baselines',
    {
      title: 'List StackNext baselines',
      description:
        'Lists immutable regression baselines saved under .stacknext/baselines. Baselines are never deleted automatically. Each summary includes the source run, scenario/sample counts and the recorded environment. Use stacknext_get_baseline for full scenario evidence.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: baselinesOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page = await toolClient('stacknext_list_baselines').listBaselines({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
        })
        const health = await healthCache.get()
        const created = page.items.map((baseline) => baseline.createdAt)
        const meta = buildMeta({
          tool: 'stacknext_list_baselines',
          health,
          firstEventTime: created.length > 0 ? Math.min(...created) : null,
          lastEventTime: created.length > 0 ? Math.max(...created) : null,
          found: page.total,
          returned: page.items.length,
          limit: page.limit,
          offset: page.offset,
          notes: [
            'Baselines are immutable snapshots. Saving a completed run creates a new baseline; deleting one requires an explicit baseline remove --yes action.',
          ],
        })
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('stacknext_list_baselines', {
    title: 'List StackNext baselines',
    description: 'Lists immutable regression baselines saved under .stacknext/baselines. Baselines are never deleted automatically. Each summary includes the source run, scenario/sample counts and the recorded environment. Use stacknext_get_baseline for full scenario evidence.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
      }), 'input'),
    outputSchema: toListedSchema(baselinesOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'stacknext_get_baseline',
    {
      title: 'Get StackNext baseline',
      description:
        'Returns one immutable baseline with its source run, environment, scenarios and verified sample evidence. Compare against a candidate run with stacknext_list_comparisons or the CLI compare command.',
      inputSchema: {
        baselineId: baselineIdSchema,
      },
      outputSchema: baselineOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const baseline: Baseline = await toolClient('stacknext_get_baseline').getBaseline(args.baselineId)
          const health = await healthCache.get()
          const meta = buildMeta({
            tool: 'stacknext_get_baseline',
            health,
            firstEventTime: baseline.createdAt,
            lastEventTime: baseline.createdAt,
            found: 1,
            returned: 1,
            identifiers: {
              baselineId: baseline.id,
              sourceRunId: baseline.sourceRunId,
            },
            notes: [
              `Baseline source run: ${baseline.sourceRunId}.`,
              ...baseline.limitations.slice(0, 3),
            ],
          })
          return textAndStructured({ ...baseline, meta })
        },
        {
          404: `No baseline with id "${args.baselineId}" was found. Call stacknext_list_baselines to find a current id.`,
          400: 'Baseline ids look like base-xxxxxxxxxxxxxxxx.',
        },
      ),
  )
  listed.set('stacknext_get_baseline', {
    title: 'Get StackNext baseline',
    description: 'Returns one immutable baseline with its source run, environment, scenarios and verified sample evidence. Compare against a candidate run with stacknext_list_comparisons or the CLI compare command.',
    inputSchema: toListedSchema(z.object({
        baselineId: baselineIdSchema,
      }), 'input'),
    outputSchema: toListedSchema(baselineOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'stacknext_list_comparisons',
    {
      title: 'List StackNext comparisons',
      description:
        'Lists saved deterministic baseline/candidate comparisons. Status is improved, regressed, unchanged or inconclusive; severity is separate. Environment differences, insufficient samples and unverified correlation make a comparison inconclusive. No significance claim is made.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: comparisonsOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page = await toolClient('stacknext_list_comparisons').listComparisons({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
        })
        const health = await healthCache.get()
        const created = page.items.map((comparison) => comparison.createdAt)
        const meta = buildMeta({
          tool: 'stacknext_list_comparisons',
          health,
          firstEventTime: created.length > 0 ? Math.min(...created) : null,
          lastEventTime: created.length > 0 ? Math.max(...created) : null,
          found: page.total,
          returned: page.items.length,
          limit: page.limit,
          offset: page.offset,
          notes: [
            'Comparison statuses are deterministic classifications from medians and thresholds, not statistical significance tests.',
          ],
        })
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('stacknext_list_comparisons', {
    title: 'List StackNext comparisons',
    description: 'Lists saved deterministic baseline/candidate comparisons. Status is improved, regressed, unchanged or inconclusive; severity is separate. Environment differences, insufficient samples and unverified correlation make a comparison inconclusive. No significance claim is made.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
      }), 'input'),
    outputSchema: toListedSchema(comparisonsOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'stacknext_get_comparison',
    {
      title: 'Get StackNext comparison',
      description:
        'Returns one comparison with per-scenario status, severity, reasons and metrics, plus environment differences and limitations. Use it to explain a regression or inconclusive result. Do not present "possible" diagnostic evidence or an inconclusive comparison as a confirmed root cause.',
      inputSchema: {
        comparisonId: comparisonIdSchema,
      },
      outputSchema: comparisonOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const comparison: Comparison = await toolClient('stacknext_get_comparison').getComparison(
            args.comparisonId,
          )
          const health = await healthCache.get()
          const reasons: string[] = []
          if (comparison.status === 'inconclusive') {
            reasons.push(
              'The comparison is inconclusive; no regression or improvement verdict is inferred.',
            )
          }
          if (!comparison.environment.compatible) {
            reasons.push(
              'Baseline and candidate environments differ. The result is environment-sensitive.',
            )
          }
          const notes = [
            ...comparison.warnings,
            ...comparison.limitations.slice(0, 4),
          ]
          const meta = buildMeta({
            tool: 'stacknext_get_comparison',
            health,
            firstEventTime: comparison.createdAt,
            lastEventTime: comparison.createdAt,
            found: 1,
            returned: 1,
            identifiers: {
              comparisonId: comparison.id,
              baselineId: comparison.baselineId,
              candidateId: comparison.candidateId,
            },
            reasons,
            notes,
          })
          return textAndStructured({ ...comparison, meta })
        },
        {
          404: `No comparison with id "${args.comparisonId}" was found. Call stacknext_list_comparisons to find a current id.`,
          400: 'Comparison ids look like cmp-xxxxxxxxxxxxxxxx.',
        },
      ),
  )
  listed.set('stacknext_get_comparison', {
    title: 'Get StackNext comparison',
    description: 'Returns one comparison with per-scenario status, severity, reasons and metrics, plus environment differences and limitations. Use it to explain a regression or inconclusive result. Do not present "possible" diagnostic evidence or an inconclusive comparison as a confirmed root cause.',
    inputSchema: toListedSchema(z.object({
        comparisonId: comparisonIdSchema,
      }), 'input'),
    outputSchema: toListedSchema(comparisonOutputSchema, 'output'),
    annotations: readOnly,
  })
}
