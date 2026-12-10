#!/usr/bin/env node
/**
 * Real end-to-end smoke test for the built StackNext CLI, collector, example
 * app, dashboard API and MCP server. Run `pnpm build` first.
 *
 * Starts a dedicated example runtime with an isolated database and stops it.
 * Stop any existing example runtime before running this suite. Phase checks
 * live in scripts/e2e/*-checks.mjs and share state through the context
 * object from scripts/e2e/context.mjs.
 */
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { createE2eContext } from './e2e/context.mjs'
import { waitForExit } from './e2e/mcp-session.mjs'
import { runCollectorChecks } from './e2e/collector-checks.mjs'
import { runDashboardChecks } from './e2e/dashboard-checks.mjs'
import { runMcpChecks } from './e2e/mcp-checks.mjs'
import { runRegressionChecks } from './e2e/regression-checks.mjs'
import { runSnapshotChecks } from './e2e/snapshot-checks.mjs'

async function main() {
  const ctx = createE2eContext()
  for (const [file, hint] of [
    [ctx.CLI, 'pnpm build'],
    [ctx.DASHBOARD_INDEX, 'pnpm build'],
    [path.join(ctx.APP_DIR, 'node_modules', 'next', 'package.json'), 'pnpm install'],
  ]) {
    if (!(await ctx.exists(file))) {
      throw new Error(`${file} is missing. Run "${hint}" first.`)
    }
  }

  let completed = false
  try {
    ctx.runtime = await ctx.startDev()

    const initial = await ctx.api('/api/health')
    ctx.assert(initial.status === 'ok', 'collector health is not ok')
    ctx.assert(
      typeof initial.instrumentation?.nextOtelVerbose?.enabled === 'boolean',
      'collector health does not report NEXT_OTEL_VERBOSE status',
    )
    if (process.env.NEXT_OTEL_VERBOSE === undefined) {
      ctx.assert(
        initial.instrumentation.nextOtelVerbose.source === 'disabled',
        `unexpected verbose source: ${initial.instrumentation.nextOtelVerbose.source}`,
      )
    }
    ctx.ok(`collector healthy on ${ctx.runtime.collectorUrl}`)

    await ctx.fetchApp('/')
    await ctx.fetchApp('/projects/1')
    await ctx.fetchApp('/api/projects')
    await ctx.fetchApp('/api/projects/1/tasks')
    await ctx.fetchApp('/api/slow?delay=350')
    await ctx.fetchApp('/api/n-plus-one')
    await ctx.fetchApp('/api/n-plus-one-fixed')
    const slowDbStatus = await ctx.fetchApp('/api/slow-db')
    ctx.assert(slowDbStatus === 200, `slow DB route returned ${slowDbStatus}`)
    const repeatedFetchStatus = await ctx.fetchApp('/api/repeated-fetch')
    ctx.assert(repeatedFetchStatus === 200, `repeated fetch route returned ${repeatedFetchStatus}`)
    await ctx.fetchApp('/actions-demo')
    const customStatus = await ctx.fetchApp('/api/custom-work')
    ctx.assert(customStatus === 200, `custom span route returned ${customStatus}`)
    const actionStatuses = {
      success: await ctx.fetchApp('/api/actions-demo?case=success'),
      failure: await ctx.fetchApp('/api/actions-demo?case=failure'),
      redirect: await ctx.fetchApp('/api/actions-demo?case=redirect'),
      'not-found': await ctx.fetchApp('/api/actions-demo?case=not-found'),
      revalidate: await ctx.fetchApp('/api/actions-demo?case=revalidate'),
      concurrent: await ctx.fetchApp('/api/actions-demo?case=concurrent'),
    }
    ctx.assert(actionStatuses.success === 200, `success action returned ${actionStatuses.success}`)
    ctx.assert(actionStatuses.failure === 500, `failure action returned ${actionStatuses.failure}`)
    ctx.assert(
      [303, 307, 308].includes(actionStatuses.redirect),
      `redirect action returned ${actionStatuses.redirect}`,
    )
    ctx.assert(
      actionStatuses['not-found'] === 404,
      `not-found action returned ${actionStatuses['not-found']}`,
    )
    ctx.assert(
      actionStatuses.revalidate === 200,
      `revalidate action returned ${actionStatuses.revalidate}`,
    )
    ctx.assert(
      actionStatuses.concurrent === 200,
      `concurrent action returned ${actionStatuses.concurrent}`,
    )
    for (let index = 0; index < 3; index += 1) {
      const errorStatus = await ctx.fetchApp('/api/error?token=e2e-url-secret&password=hunter2')
      ctx.assert(errorStatus === 500, `error route returned ${errorStatus}, expected 500`)
    }
    ctx.ok('example app routes and Server Action scenarios exercised')

    const { slowTraceId, errorId, diagnosticId } = await runCollectorChecks(ctx)

    const regression = await runRegressionChecks(ctx)

    const snapshot = await runSnapshotChecks(ctx)

    const createdCase = JSON.parse(
      ctx.runCli([
        'case',
        'new',
        '--title',
        'E2E investigation',
        '--hypothesis',
        'The slow route issues bounded database work',
        '--evidence',
        `trace:${slowTraceId}`,
        '--json',
      ]),
    )
    ctx.assert(createdCase.id?.startsWith('case_'), 'case new returned no id')
    ctx.assert(createdCase.status === 'open', 'new case is not open')
    const addedCase = JSON.parse(
      ctx.runCli([
        'case',
        'add',
        createdCase.id,
        '--evidence',
        `error:${errorId}`,
        '--note',
        'verified with e2e fixture',
        '--json',
      ]),
    )
    ctx.assert(addedCase.evidence.length === 2, 'case add did not append evidence')
    ctx.assert(addedCase.events.length === 3, 'case add did not append events')
    const closedCase = JSON.parse(
      ctx.runCli(['case', 'close', createdCase.id, '--status', 'verified', '--json']),
    )
    ctx.assert(closedCase.status === 'verified', 'case close did not set status')
    const caseList = JSON.parse(ctx.runCli(['case', 'list', '--json']))
    ctx.assert(
      caseList.items.some((entry) => entry.id === createdCase.id),
      'case list is missing the new case',
    )
    const apiCase = await ctx.api(`/api/cases/${createdCase.id}`)
    ctx.assert(apiCase.id === createdCase.id, 'collector case detail returned the wrong case')
    for (const secret of ctx.secrets) {
      ctx.assert(!JSON.stringify(apiCase).includes(secret), `secret ${secret} leaked into a case`)
    }
    ctx.ok('CLI case round-trip writes append-only evidence and the collector reads it')

    const verified = JSON.parse(
      ctx.runCli(['verify', '--trace', slowTraceId, '--expect-status', '200', '--json']),
    )
    ctx.assert(verified.result === 'supported', `verify returned ${verified.result}, expected supported`)
    ctx.assert(verified.checks[0]?.predicate === 'requestStatus', 'verify has no requestStatus check')
    ctx.assert(typeof verified.revision === 'number', 'verify result has no revision')
    const contradictedRun = ctx.runCliAllowFailure([
      'verify', '--trace', slowTraceId, '--expect-status', '500', '--json',
    ])
    ctx.assert(contradictedRun.status === 1, `contradicted verify exited ${contradictedRun.status}`)
    const contradicted = JSON.parse(contradictedRun.stdout)
    ctx.assert(contradicted.result === 'contradicted', 'wrong expected status was not contradicted')
    const unverifiableRun = ctx.runCliAllowFailure([
      'verify', '--diagnostic', 'diag-00000000-00000000', '--expect-status', 'observed', '--json',
    ])
    ctx.assert(unverifiableRun.status === 2, `unverifiable verify exited ${unverifiableRun.status}`)
    const unverifiable = JSON.parse(unverifiableRun.stdout)
    ctx.assert(unverifiable.result === 'unverifiable', 'missing evidence was not unverifiable')
    ctx.ok('stacknext verify returns supported, contradicted and unverifiable with bounded checks')

    await runMcpChecks(ctx, { errorId, diagnosticId, regression, snapshot })

    await runDashboardChecks(ctx, { diagnosticId, slowTraceId, regression, snapshot, createdCase })

    const deleted = JSON.parse(
      ctx.runCli(['snapshot', 'delete', snapshot.snapshotId, '--yes', '--json']),
    )
    ctx.assert(deleted.deleted === true, 'CLI snapshot delete did not report success')
    const afterDelete = await ctx.api('/api/snapshots?limit=200')
    ctx.assert(
      !afterDelete.items.some((entry) => entry.id === snapshot.snapshotId),
      'snapshot is still listed after deletion',
    )
    ctx.ok('CLI snapshot delete removes the saved snapshot')

    completed = true
    console.log(`\n${ctx.passed} checks passed.`)
  } finally {
    if (ctx.spawned) {
      console.log('\nStopping spawned StackNext...')
      ctx.killDevProcess('SIGTERM')
      const exited = ctx.devProcess ? await waitForExit(ctx.devProcess, 8_000) : true
      if (!exited) {
        ctx.killDevProcess('SIGKILL')
        await waitForExit(ctx.devProcess, 2_000)
      }
      await rm(ctx.RUNTIME_FILE, { force: true })
      if (!completed && ctx.devLog.trim() !== '') {
        console.error('\n--- stacknext dev output ---')
        console.error(ctx.devLog.trim())
      }
    } else {
      console.log('\nReused an existing StackNext process; left it running.')
    }
  }
}

main().catch((error) => {
  console.error(`\nE2E failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
