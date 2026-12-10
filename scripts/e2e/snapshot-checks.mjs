export async function runSnapshotChecks(ctx) {
  const saved = JSON.parse(
    ctx.runCli(['snapshot', 'save', '--label', 'e2e snapshot', '--json']),
  )
  ctx.assert(saved.id?.startsWith('snap-'), 'snapshot save returned no id')
  ctx.assert(saved.source === 'manual', `snapshot source is ${saved.source}`)
  ctx.assert(saved.label === 'e2e snapshot', 'snapshot label was not preserved')
  ctx.assert(saved.stats.spans > 0, 'snapshot contains no spans')
  ctx.ok(`manual snapshot ${saved.id} saved with ${saved.stats.spans} spans`)

  const list = await ctx.api('/api/snapshots?limit=200')
  ctx.assert(
    list.items.some((snapshot) => snapshot.id === saved.id),
    'collector snapshot list is missing the saved snapshot',
  )
  const detail = await ctx.api(`/api/snapshots/${saved.id}`)
  ctx.assert(detail.snapshot.id === saved.id, 'snapshot detail returned the wrong id')
  ctx.assert(detail.config.collector.retentionMs > 0, 'snapshot has no captured config')
  ctx.assert(detail.limitations.length > 0, 'snapshot has no limitations')
  ctx.assert(detail.traces.length > 0, 'snapshot has no traces')
  ctx.assert(detail.errors.length > 0, 'snapshot has no errors')
  ctx.assert(detail.databaseQueries.length > 0, 'snapshot has no database queries')
  ctx.assert(!('diagnostics' in detail), 'snapshot detail contains live diagnostics')
  const traceId = detail.traces[0].traceId
  const errorId = detail.errors[0].id

  const traces = await ctx.api(`/api/snapshots/${saved.id}/traces?limit=200`)
  ctx.assert(
    traces.items.some((trace) => trace.traceId === traceId),
    'snapshot trace list is missing the detail trace',
  )
  const trace = await ctx.api(`/api/snapshots/${saved.id}/traces/${traceId}`)
  ctx.assert(trace.traceId === traceId, 'snapshot trace detail returned the wrong trace')
  ctx.assert(trace.spans.length > 0, 'snapshot trace detail has no spans')
  ctx.assert(!('diagnostics' in trace), 'snapshot trace detail contains live diagnostics')
  const errors = await ctx.api(`/api/snapshots/${saved.id}/errors?limit=200`)
  ctx.assert(
    errors.items.some((error) => error.id === errorId),
    'snapshot error list is missing the detail error',
  )
  const error = await ctx.api(`/api/snapshots/${saved.id}/errors/${errorId}`)
  ctx.assert(error.error.id === errorId, 'snapshot error detail returned the wrong error')
  const database = await ctx.api(`/api/snapshots/${saved.id}/database?limit=200`)
  ctx.assert(database.items.length > 0, 'snapshot database list is empty')
  ctx.ok(
    `snapshot scoped reads return trace ${traceId.slice(0, 8)}…, error ${errorId} and ${database.items.length} queries`,
  )

  const exported = await ctx.api(`/api/snapshots/${saved.id}/export`)
  ctx.assert(exported.format === 'stacknext-export', 'snapshot export format mismatch')
  ctx.assert(exported.exportedAt === saved.createdAt, 'snapshot export time mismatch')
  ctx.assert(!('diagnostics' in exported), 'snapshot export contains live diagnostics')

  const cliList = JSON.parse(ctx.runCli(['snapshot', 'list', '--json', '--limit', '200']))
  ctx.assert(
    cliList.items.some((snapshot) => snapshot.id === saved.id),
    'CLI snapshot list is missing the saved snapshot',
  )
  const cliShow = JSON.parse(ctx.runCli(['snapshot', 'show', saved.id, '--json']))
  ctx.assert(cliShow.id === saved.id, 'CLI snapshot show returned the wrong snapshot')
  const cliExport = JSON.parse(ctx.runCli(['snapshot', 'export', saved.id, '--stdout']))
  ctx.assert(cliExport.format === 'stacknext-export', 'CLI snapshot export format mismatch')
  ctx.ok('CLI snapshot save, list, show and export agree with the collector')

  for (const secret of ctx.secrets) {
    ctx.assert(
      !JSON.stringify(detail).includes(secret),
      `secret ${secret} leaked into snapshot detail`,
    )
    ctx.assert(
      !JSON.stringify(trace).includes(secret),
      `secret ${secret} leaked into snapshot trace`,
    )
    ctx.assert(
      !JSON.stringify(exported).includes(secret),
      `secret ${secret} leaked into snapshot export`,
    )
    ctx.assert(
      !JSON.stringify(cliShow).includes(secret),
      `secret ${secret} leaked into CLI snapshot show`,
    )
    ctx.assert(
      !JSON.stringify(cliExport).includes(secret),
      `secret ${secret} leaked into CLI snapshot export`,
    )
  }
  ctx.ok('snapshot records contain no captured ctx.secrets')

  return { snapshotId: saved.id, traceId, errorId }
}
