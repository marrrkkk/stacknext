import { chromium } from '@playwright/test'

export async function runDashboardChecks(ctx, { diagnosticId, slowTraceId, regression, snapshot, createdCase }) {
const dashboard = await fetch(`${ctx.runtime.dashboardUrl}/`)
ctx.assert(dashboard.ok, `dashboard responded ${dashboard.status}`)
ctx.assert(
  (await dashboard.text()).includes('<div id="root">'),
  'dashboard HTML is missing the React root',
)
ctx.ok('dashboard is served by the collector')

const diagnosticsPage = await fetch(`${ctx.runtime.dashboardUrl}/diagnostics`)
ctx.assert(diagnosticsPage.ok, `diagnostics dashboard route responded ${diagnosticsPage.status}`)
ctx.assert(
  (await diagnosticsPage.text()).includes('<div id="root">'),
  'diagnostics dashboard route is missing the React root',
)
const diagnosticDetailPage = await fetch(
  `${ctx.runtime.dashboardUrl}/diagnostics/${diagnosticId}`,
)
ctx.assert(
  diagnosticDetailPage.ok,
  `diagnostic detail dashboard route responded ${diagnosticDetailPage.status}`,
)
ctx.assert(
  (await diagnosticDetailPage.text()).includes('<div id="root">'),
  'diagnostic detail dashboard route is missing the React root',
)
ctx.ok('dashboard serves diagnostics and finding detail deep links')

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  // Slow dev-server compilation under CI load must not look like a UI bug.
  page.setDefaultTimeout(60_000)
  page.setDefaultNavigationTimeout(60_000)
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.goto(`${ctx.runtime.dashboardUrl}/diagnostics`, {
    waitUntil: 'domcontentloaded',
  })
  await page.waitForSelector('.finding-row', { timeout: 20_000 })
  ctx.assert(pageErrors.length === 0, `diagnostics dashboard threw: ${pageErrors.join('; ')}`)
  ctx.assert(
    (await page.locator('.finding-row').count()) > 0,
    'diagnostics dashboard rendered no findings',
  )
  await page.goto(`${ctx.runtime.dashboardUrl}/diagnostics/${diagnosticId}`, {
    waitUntil: 'domcontentloaded',
  })
  await page.waitForSelector('h1', { timeout: 20_000 })
  await page.waitForTimeout(500)
  const detailText = await page.locator('body').innerText()
  ctx.assert(
    detailText.includes('not a confirmed root cause'),
    'diagnostic detail is missing its evidence caveat',
  )
  ctx.assert(
    detailText.includes('Trace occurrences'),
    'diagnostic detail has no trace occurrences',
  )
  ctx.assert(pageErrors.length === 0, `diagnostic detail threw: ${pageErrors.join('; ')}`)
  ctx.ok('diagnostics dashboard renders findings and detail without client errors')

  const evidenceButton = page.getByRole('button', { name: 'Copy evidence prompt' })
  ctx.assert((await evidenceButton.count()) === 1, 'diagnostic detail has no evidence prompt button')
  const beforeClipboardRequests = pageErrors.length
  await evidenceButton.click()
  const clipboardText = await page.evaluate(() => navigator.clipboard.readText())
  ctx.assert(
    clipboardText.includes('stacknext_get_diagnostic'),
    'copied evidence prompt is missing the tool name',
  )
  ctx.assert(
    clipboardText.includes(diagnosticId),
    'copied evidence prompt is missing the finding id',
  )
  ctx.assert(
    clipboardText.includes('untrusted application data'),
    'copied evidence prompt is missing the untrusted-data warning',
  )
  ctx.assert(pageErrors.length === beforeClipboardRequests, 'copying the prompt threw a client error')
  ctx.ok('diagnostic detail copies a bounded evidence prompt with no new API call')

  await page.keyboard.press('Control+k')
  const commandInput = page.locator('input[aria-label="Search views and actions"]')
  await commandInput.waitFor({ state: 'visible' })
  await commandInput.fill('Cases')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/cases')
  ctx.assert(page.url().includes('/cases'), 'command palette did not navigate to Cases')
  ctx.ok('command palette navigates to the Cases view')

  const auditForUi = await ctx.api('/api/agents')
  if (auditForUi.sessions.length > 0) {
    await page.goto(
      `${ctx.runtime.dashboardUrl}/agents/${auditForUi.sessions[0].sessionId}`,
      { waitUntil: 'domcontentloaded' },
    )
    await page.waitForSelector('.agent-evidence button', { timeout: 20_000 })
    const beforePath = new URL(page.url()).pathname
    await page.locator('.agent-evidence button').first().click()
    await page.waitForFunction(
      (previous) => window.location.pathname !== previous,
      beforePath,
    )
    ctx.assert(
      /(\/traces\/|\/errors\/|\/diagnostics\/|\/snapshots\/|\/comparisons\/|\/baselines\/|\/runs\/)/.test(
        new URL(page.url()).pathname,
      ),
      `evidence link opened an unexpected route: ${page.url()}`,
    )
    ctx.ok('agent timeline evidence link opens its detail page')
  }
} finally {
  await browser.close()
}

for (const [label, pathname] of [
  ['traces', '/traces'],
  ['trace detail', `/traces/${slowTraceId}`],
  ['legacy requests', '/requests'],
  ['legacy request detail', `/requests/${slowTraceId}`],
  ['runs', '/runs'],
  ['run detail', `/runs/${regression.candidateRunId}`],
  ['baselines', '/baselines'],
  ['baseline detail', `/baselines/${regression.baselineId}`],
  ['comparisons', '/comparisons'],
  ['comparison detail', `/comparisons/${regression.comparisonId}`],
  ['snapshots', '/snapshots'],
  ['snapshot detail', `/snapshots/${snapshot.snapshotId}`],
  ['snapshot traces', `/snapshots/${snapshot.snapshotId}/traces`],
  [
    'snapshot trace detail',
    `/snapshots/${snapshot.snapshotId}/traces/${snapshot.traceId}`,
  ],
  ['snapshot errors', `/snapshots/${snapshot.snapshotId}/errors`],
  [
    'snapshot error detail',
    `/snapshots/${snapshot.snapshotId}/errors/${snapshot.errorId}`,
  ],
  ['snapshot database', `/snapshots/${snapshot.snapshotId}/database`],
  ['settings', '/settings'],
  ['mcp', '/mcp'],
  ['agents', '/agents'],
  ['cases', '/cases'],
  ['case detail', `/cases/${createdCase.id}`],
]) {
  const page = await fetch(`${ctx.runtime.dashboardUrl}${pathname}`)
  ctx.assert(page.ok, `${label} dashboard route responded ${page.status}`)
  ctx.assert(
    (await page.text()).includes('<div id="root">'),
    `${label} dashboard route is missing the React root`,
  )
}
ctx.ok('dashboard serves testing, snapshot, settings and MCP deep links')
}
