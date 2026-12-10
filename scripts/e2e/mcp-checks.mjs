import { spawn } from 'node:child_process'
import { McpSession } from './mcp-session.mjs'
import { fetchJson } from './context.mjs'

export async function runMcpChecks(ctx, { errorId, diagnosticId, regression, snapshot }) {
  const child = spawn(
    process.execPath,
    [ctx.CLI, 'mcp', '--collector', ctx.runtime.collectorUrl, '--token', ctx.runtime.token],
    {
      cwd: ctx.APP_DIR,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    },
  )
  const session = new McpSession(child)
  try {
    const initialize = await session.request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'stacknext-e2e', version: ctx.RELEASE_VERSION },
    })
    ctx.assert(initialize.serverInfo?.name === 'stacknext', 'MCP server name mismatch')
    ctx.assert(
      initialize.serverInfo?.version === ctx.RELEASE_VERSION,
      `MCP server version mismatch: ${initialize.serverInfo?.version}`,
    )
    ctx.assert(
      initialize.instructions?.includes('get_project_summary'),
      'MCP server instructions are missing',
    )
    ctx.assert(
      initialize.instructions?.includes('coverage'),
      'MCP server instructions do not mention coverage',
    )
    ctx.assert(
      initialize.instructions?.includes('stacknext_list_test_runs'),
      'MCP server instructions do not mention regression runs',
    )
    ctx.assert(
      initialize.instructions?.includes('stacknext_list_snapshots'),
      'MCP server instructions do not mention snapshots',
    )
    session.send({ jsonrpc: '2.0', method: 'notifications/initialized' })
    ctx.ok('MCP initialize with instructions')

    const tools = await session.request('tools/list', {})
    const names = new Set(tools.tools.map((tool) => tool.name))
    for (const name of [
      'get_investigation_brief',
      'get_case',
      'list_cases',
      'get_project_summary',
      'list_requests',
      'get_request',
      'list_traces',
      'get_trace',
      'list_errors',
      'get_error',
      'list_database_queries',
      'find_slow_requests',
      'stacknext_list_diagnostics',
      'stacknext_get_diagnostic',
      'stacknext_list_test_runs',
      'stacknext_get_test_run',
      'stacknext_list_baselines',
      'stacknext_get_baseline',
      'stacknext_list_comparisons',
      'stacknext_get_comparison',
      'stacknext_list_snapshots',
      'stacknext_get_snapshot',
      'stacknext_get_snapshot_trace',
    ]) {
      ctx.assert(names.has(name), `MCP tool ${name} is missing`)
    }
    ctx.assert(tools.tools.length === 23, `MCP exposes ${tools.tools.length} tools, expected 23`)
    const notReadOnly = tools.tools.find(
      (tool) => tool.annotations?.readOnlyHint !== true,
    )
    ctx.assert(!notReadOnly, `MCP tool ${notReadOnly?.name} is not marked read-only`)
    const withoutSchema = tools.tools.find((tool) => !tool.outputSchema)
    ctx.assert(!withoutSchema, `MCP tool ${withoutSchema?.name} has no output schema`)
    ctx.ok('MCP exposes 23 read-only tools with output schemas')

    const prompts = await session.request('prompts/list', {})
    const promptNames = new Set(prompts.prompts.map((prompt) => prompt.name))
    for (const name of [
      'diagnose-error',
      'investigate-slow-request',
      'inspect-database-activity',
      'investigate-trace',
      'diagnose-runtime-issue',
    ]) {
      ctx.assert(promptNames.has(name), `MCP prompt ${name} is missing`)
    }
    const prompt = await session.request('prompts/get', {
      name: 'diagnose-error',
      arguments: errorId ? { errorId } : {},
    })
    ctx.assert(
      prompt.messages?.[0]?.content?.text?.includes('get_error'),
      'MCP diagnose-error prompt is not actionable',
    )
    ctx.ok('MCP exposes 5 guided prompts')

    const summary = await session.request('tools/call', {
      name: 'get_project_summary',
      arguments: {},
    })
    const summaryPayload = JSON.parse(summary.content[0].text)
    ctx.assert(summaryPayload.summary?.totalRequests > 0, 'MCP summary has no requests')
    ctx.assert(summary.structuredContent?.meta?.tool === 'get_project_summary', 'MCP summary structured content is missing')
    ctx.assert(
      summary.structuredContent.meta.connection.instrumentation === 'connected',
      'MCP summary does not report a connected instrumentation',
    )
    ctx.assert(
      summaryPayload.coverage?.items?.some(
        (item) => item.id === 'custom.spans' && item.status === 'observed',
      ),
      'MCP summary coverage does not show observed custom spans',
    )
    ctx.assert(
      summary.structuredContent.meta.coverage?.requestsInSample > 0,
      'MCP summary meta is missing coverage counts',
    )
    ctx.ok('MCP get_project_summary with structured coverage metadata')

    const slow = await session.request('tools/call', {
      name: 'find_slow_requests',
      arguments: { minDurationMs: 250, limit: 5 },
    })
    const slowPayload = JSON.parse(slow.content[0].text)
    ctx.assert(slowPayload.items.length > 0, 'MCP found no slow requests')
    ctx.assert(
      slowPayload.items.every((request) => request.durationMs >= 250),
      'MCP slow-request filter returned a fast request',
    )
    ctx.assert(
      slow.structuredContent?.meta?.result?.found >= slow.structuredContent?.meta?.result?.returned,
      'MCP slow-request pagination metadata is inconsistent',
    )
    ctx.ok('MCP find_slow_requests with pagination metadata')

    const diagnosticList = await session.request('tools/call', {
      name: 'stacknext_list_diagnostics',
      arguments: { limit: 100 },
    })
    const diagnosticPayload = JSON.parse(diagnosticList.content[0].text)
    ctx.assert(
      diagnosticPayload.items?.some((finding) => finding.id === diagnosticId),
      'MCP diagnostics list is missing the expected finding',
    )
    ctx.assert(
      diagnosticList.structuredContent?.meta?.tool === 'stacknext_list_diagnostics',
      'MCP diagnostics metadata is missing',
    )
    ctx.assert(
      diagnosticList.structuredContent.meta.notes?.some((note) =>
        note.includes('not confirmed root causes'),
      ),
      'MCP diagnostics output is missing the root-cause caveat',
    )
    const diagnostic = await session.request('tools/call', {
      name: 'stacknext_get_diagnostic',
      arguments: { diagnosticId },
    })
    const diagnosticDetail = JSON.parse(diagnostic.content[0].text)
    ctx.assert(
      diagnosticDetail.finding?.id === diagnosticId,
      'MCP diagnostic detail returned the wrong finding',
    )
    const relatedTraceId = diagnosticDetail.finding?.traceIds?.[0]
    ctx.assert(relatedTraceId, 'MCP diagnostic finding has no related trace')
    ctx.assert(
      diagnosticDetail.trace?.traceId === relatedTraceId,
      'MCP diagnostic detail is missing the related trace',
    )
    ctx.assert(
      diagnosticDetail.meta?.identifiers?.diagnosticId === diagnosticId,
      'MCP diagnostic metadata is missing identifiers',
    )
    const traceWithDiagnostics = await session.request('tools/call', {
      name: 'get_trace',
      arguments: { traceId: relatedTraceId },
    })
    ctx.assert(
      traceWithDiagnostics.structuredContent?.diagnostics?.some(
        (reference) => reference.id === diagnosticId,
      ),
      'MCP get_trace is missing additive diagnostic references',
    )
    ctx.assert(
      traceWithDiagnostics.structuredContent.meta.notes?.some((note) =>
        note.includes('diagnostic finding'),
      ),
      'MCP get_trace is missing its diagnostic note',
    )
    ctx.ok('MCP diagnostics, detail and get_trace references agree')

    const runList = await session.request('tools/call', {
      name: 'stacknext_list_test_runs',
      arguments: { limit: 200 },
    })
    const runListPayload = runList.structuredContent
    ctx.assert(
      runListPayload?.items?.some((run) => run.id === regression.candidateRunId) &&
        runListPayload.items.some((run) => run.id === regression.baselineRunId),
      'MCP test-run list is missing a capture run',
    )
    ctx.assert(
      runListPayload.meta?.tool === 'stacknext_list_test_runs',
      'MCP test-run list metadata is missing',
    )
    const runDetail = await session.request('tools/call', {
      name: 'stacknext_get_test_run',
      arguments: { runId: regression.candidateRunId },
    })
    ctx.assert(
      runDetail.structuredContent?.scenarios?.length === 3,
      'MCP test-run detail is missing scenarios',
    )
    ctx.assert(
      runDetail.structuredContent.meta?.identifiers?.runId ===
        regression.candidateRunId,
      'MCP test-run detail metadata is missing its identifier',
    )
    const baselineList = await session.request('tools/call', {
      name: 'stacknext_list_baselines',
      arguments: { limit: 200 },
    })
    ctx.assert(
      baselineList.structuredContent?.items?.some(
        (baseline) => baseline.id === regression.baselineId,
      ),
      'MCP baseline list is missing the saved baseline',
    )
    const baselineDetail = await session.request('tools/call', {
      name: 'stacknext_get_baseline',
      arguments: { baselineId: regression.baselineId },
    })
    ctx.assert(
      baselineDetail.structuredContent?.sourceRunId === regression.baselineRunId &&
        baselineDetail.structuredContent.scenarios?.length === 3,
      'MCP baseline detail disagrees with the saved baseline',
    )
    const comparisonList = await session.request('tools/call', {
      name: 'stacknext_list_comparisons',
      arguments: { limit: 200 },
    })
    ctx.assert(
      comparisonList.structuredContent?.items?.some(
        (entry) => entry.id === regression.comparisonId,
      ),
      'MCP comparison list is missing the saved comparison',
    )
    const comparisonDetail = await session.request('tools/call', {
      name: 'stacknext_get_comparison',
      arguments: { comparisonId: regression.comparisonId },
    })
    ctx.assert(
      comparisonDetail.structuredContent?.candidateId ===
        regression.candidateRunId &&
        comparisonDetail.structuredContent.summary?.scenarios === 3,
      'MCP comparison detail disagrees with the saved comparison',
    )
    ctx.assert(
      comparisonDetail.structuredContent.meta?.notes?.some((note) =>
        note.includes('significance'),
      ),
      'MCP comparison detail is missing the no-significance note',
    )
    ctx.ok('MCP regression runs, baselines and comparisons agree')

    const snapshotList = await session.request('tools/call', {
      name: 'stacknext_list_snapshots',
      arguments: { limit: 200 },
    })
    ctx.assert(
      snapshotList.structuredContent?.items?.some(
        (entry) => entry.id === snapshot.snapshotId,
      ),
      'MCP snapshot list is missing the saved snapshot',
    )
    ctx.assert(
      snapshotList.structuredContent.meta?.notes?.some((note) =>
        note.includes('frozen copies'),
      ),
      'MCP snapshot list is missing the frozen-evidence note',
    )
    const snapshotDetail = await session.request('tools/call', {
      name: 'stacknext_get_snapshot',
      arguments: { snapshotId: snapshot.snapshotId },
    })
    ctx.assert(
      snapshotDetail.structuredContent?.snapshot?.id === snapshot.snapshotId,
      'MCP snapshot detail returned the wrong snapshot',
    )
    ctx.assert(
      snapshotDetail.structuredContent.traces?.some(
        (trace) => trace.traceId === snapshot.traceId,
      ),
      'MCP snapshot detail is missing the scoped trace',
    )
    ctx.assert(
      snapshotDetail.structuredContent.meta?.identifiers?.snapshotId ===
        snapshot.snapshotId,
      'MCP snapshot detail metadata is missing its identifier',
    )
    const snapshotTrace = await session.request('tools/call', {
      name: 'stacknext_get_snapshot_trace',
      arguments: {
        snapshotId: snapshot.snapshotId,
        traceId: snapshot.traceId,
      },
    })
    ctx.assert(
      snapshotTrace.structuredContent?.traceId === snapshot.traceId,
      'MCP snapshot trace returned the wrong trace',
    )
    ctx.assert(
      !snapshotTrace.structuredContent.diagnostics,
      'MCP snapshot trace contains live diagnostics',
    )
    ctx.ok('MCP snapshots, detail and scoped trace agree')

    if (errorId) {
      const listed = await session.request('tools/call', {
        name: 'list_errors',
        arguments: { limit: 10 },
      })
      const listedItems = listed.structuredContent?.items ?? []
      ctx.assert(listedItems.length > 0, 'MCP list_errors returned no errors')
      ctx.assert(
        listedItems.every((entry) => entry.stack === undefined),
        'MCP list_errors leaked stacks by default',
      )
      const detail = await session.request('tools/call', {
        name: 'get_error',
        arguments: { errorId },
      })
      ctx.assert(
        typeof detail.structuredContent?.error?.stack === 'string',
        'MCP get_error did not return the error stack',
      )
      ctx.ok('MCP list_errors omits stacks and get_error returns one')
    }

    const brief = await session.request('tools/call', {
      name: 'get_investigation_brief',
      arguments: {},
    })
    ctx.assert(brief.structuredContent?.meta?.trust === 'untrusted-application-data', 'MCP brief is missing the trust marker')
    ctx.assert(typeof brief.structuredContent?.meta?.revision === 'number', 'MCP brief is missing the revision')
    ctx.assert(brief.structuredContent?.suggestedCalls?.length > 0, 'MCP brief has no suggested calls')
    ctx.ok('MCP investigation brief is bounded and labelled')

    const caseListResult = await session.request('tools/call', {
      name: 'list_cases',
      arguments: { limit: 10 },
    })
    ctx.assert(
      caseListResult.structuredContent?.items?.length > 0,
      'MCP list_cases returned no cases',
    )
    const listedCase = caseListResult.structuredContent.items[0]
    const caseDetailResult = await session.request('tools/call', {
      name: 'get_case',
      arguments: { caseId: listedCase.id },
    })
    ctx.assert(
      caseDetailResult.structuredContent?.id === listedCase.id,
      'MCP get_case returned the wrong case',
    )
    ctx.assert(
      caseDetailResult.structuredContent?.meta?.trust === 'untrusted-application-data',
      'MCP case result is missing the trust marker',
    )
    ctx.ok('MCP reads local cases read-only with trust metadata')

    const agentState = await fetchJson(`${ctx.runtime.collectorUrl}/api/agents`, ctx.runtime.token)
    ctx.assert(agentState.enabled === true, 'agent audit is not enabled by default')
    ctx.assert(agentState.sessions.length > 0, 'MCP reads were not attributed to a session')
    ctx.assert(
      agentState.sessions.some((session0) => session0.toolCalls > 0),
      'no attributed tool call was recorded',
    )
    ctx.assert(
      agentState.sessions.some((session0) => session0.client?.name === 'stacknext-e2e'),
      'MCP client identity from initialize was not attributed',
    )
    const serializedAgents = JSON.stringify(agentState)
    for (const secret of [
      'demo-url-secret',
      'super-secret-demo-token',
      'hunter2',
      'action-attribute-secret',
      'custom-attribute-secret',
      'custom-url-secret',
      'e2e-url-secret',
    ]) {
      ctx.assert(!serializedAgents.includes(secret), `secret ${secret} leaked into the agent audit`)
    }
    ctx.ok('MCP reads are attributed without capturing query values or ctx.secrets')
  } finally {
    await session.close()
  }
}
