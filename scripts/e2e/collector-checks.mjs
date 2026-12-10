import { STACKNEXT_DIAGNOSTICS_RULE_SET_VERSION } from '../../packages/core/dist/index.js'

export async function runCollectorChecks(ctx) {
const health = await ctx.waitFor('captured request telemetry', async () => {
  const value = await ctx.api('/api/health')
  if (
    value.counts.requests < 18 ||
    value.counts.errors < 3 ||
    value.counts.databaseQueries < 5
  ) {
    return null
  }
  // A reused runtime may already satisfy the counters, so also wait for the
  // routes exercised above to be ingested before reading the request list.
  const recent = await ctx.api('/api/requests?limit=100&sort=recent')
  return recent.items.some((request) => request.route === '/api/slow') &&
    recent.items.some((request) => request.route === '/api/error') &&
    recent.items.some((request) => request.route === '/api/custom-work') &&
    recent.items.some((request) => request.route === '/api/n-plus-one') &&
    recent.items.some((request) => request.route === '/api/n-plus-one-fixed') &&
    recent.items.some((request) => request.route === '/api/slow-db') &&
    recent.items.some((request) => request.route === '/api/repeated-fetch') &&
    recent.items.filter((request) => request.route === '/api/error').length >= 3 &&
    recent.items.filter((request) => request.route === '/api/actions-demo').length >= 6
    ? value
    : null
}, 60_000)
ctx.assert(health.connected, 'instrumentation is not connected')
ctx.assert(health.counts.spans > 0, 'no spans were captured')
ctx.ok(
  `${health.counts.requests} requests · ${health.counts.spans} spans · ${health.counts.databaseQueries} queries · ${health.counts.errors} errors`,
)

const requests = await ctx.api('/api/requests?limit=100&sort=recent')
const slow = requests.items.find((request) => request.route === '/api/slow')
ctx.assert(slow, 'slow request was not captured')
ctx.assert(slow.slow === true, 'slow request was not marked slow')
const failed = requests.items.find((request) => request.route === '/api/error')
ctx.assert(failed, 'failing request was not captured')
ctx.assert(failed.failed === true && failed.statusClass === '5xx', 'failing request status is wrong')
ctx.ok('request list marks slow and failed requests')

const slowDetail = await ctx.api(`/api/traces/${slow.traceId}`)
ctx.assert(slowDetail.spans.length >= 3, 'slow request trace has too few spans')
ctx.assert(slowDetail.databaseQueries.length >= 1, 'slow request has no database query')
ctx.assert(slowDetail.durationMs >= 250, 'slow request trace duration is too low')
ctx.ok(`slow trace ${slow.traceId.slice(0, 8)}… has ${slowDetail.spans.length} spans`)

const custom = requests.items.find((request) => request.route === '/api/custom-work')
ctx.assert(custom, 'custom span request was not captured')
const customDetail = await ctx.api(`/api/traces/${custom.traceId}`)
const customSpans = customDetail.spans.filter((span) =>
  span.name.startsWith('demo.custom.'),
)
ctx.assert(customSpans.length >= 2, 'manual custom spans were not captured')
const asyncSpan = customSpans.find((span) => span.name === 'demo.custom.async')
const syncSpan = customSpans.find((span) => span.name === 'demo.custom.sync')
ctx.assert(asyncSpan, 'async custom span is missing')
ctx.assert(syncSpan, 'sync custom span is missing')
ctx.assert(
  asyncSpan.attributes['stacknext.span.kind'] === 'custom',
  'custom span marker is missing',
)
ctx.assert(
  asyncSpan.attributes.authorization === '[redacted]',
  'sensitive custom span attribute was not redacted',
)
ctx.assert(
  syncSpan.parentSpanId === asyncSpan.spanId,
  'sync custom span is not linked to its async parent',
)
ctx.assert(
  !JSON.stringify(customDetail).includes('custom-attribute-secret'),
  'custom attribute secret leaked into trace detail',
)
ctx.assert(
  !JSON.stringify(customDetail).includes('custom-url-secret'),
  'custom URL query leaked into trace detail',
)
ctx.ok(`custom spans are linked and redacted in trace ${custom.traceId.slice(0, 8)}…`)

const actionRequests = requests.items.filter(
  (request) => request.route === '/api/actions-demo',
)
ctx.assert(actionRequests.length >= 6, 'Server Action scenarios were not all captured')
const actionDetails = await Promise.all(
  actionRequests.map((request) => ctx.api(`/api/traces/${request.traceId}`)),
)
const actionSpans = actionDetails
  .flatMap((detail) => detail.spans)
  .filter((span) => span.attributes['stacknext.span.kind'] === 'action')
const actionByName = new Map(actionSpans.map((span) => [span.name, span]))
for (const name of [
  'action/create-task',
  'action/failing',
  'action/redirect',
  'action/not-found',
  'action/revalidate',
  'action/concurrent-0',
  'action/concurrent-1',
  'action/concurrent-2',
]) {
  ctx.assert(actionByName.has(name), `Server Action span ${name} is missing`)
}
const successSpan = actionByName.get('action/create-task')
ctx.assert(
  successSpan?.attributes.authorization === '[redacted]',
  'sensitive action attribute was not redacted',
)
ctx.assert(
  successSpan?.attributes['app.form.fields'] === 1,
  'FormData metadata was not recorded on the action span',
)
const failedSpan = actionByName.get('action/failing')
ctx.assert(failedSpan?.status === 'error', 'failing action span was not marked as an error')
ctx.assert(
  failedSpan?.statusMessage?.includes('[redacted]'),
  'failing action status message was not redacted',
)
for (const name of ['action/redirect', 'action/not-found']) {
  const span = actionByName.get(name)
  ctx.assert(span?.status !== 'error', `${name} control flow was marked as an error`)
}
ctx.assert(
  !JSON.stringify(actionDetails).includes('action-attribute-secret'),
  'action attribute secret leaked into trace detail',
)
ctx.ok(`Server Action success, failure, FormData and control flow spans captured`)

const coverage = await ctx.api('/api/coverage')
const coverageById = new Map(coverage.items.map((item) => [item.id, item]))
ctx.assert(coverageById.get('custom.spans')?.status === 'observed', 'custom spans are not covered')
ctx.assert(
  coverageById.get('custom.server-actions')?.status === 'observed',
  'Server Actions are not covered',
)
ctx.assert(coverage.sample.requests > 0, 'coverage sample has no requests')
ctx.assert(
  coverage.statusCounts &&
    Object.values(coverage.statusCounts).reduce((sum, value) => sum + value, 0) ===
      coverage.items.length,
  'coverage status counts are inconsistent',
)
const scoreKey = /(percent|score)/i
ctx.assert(
  !Object.keys(coverage).some((key) => scoreKey.test(key)),
  'coverage report has a top-level percentage or score field',
)
ctx.assert(
  coverage.items.every(
    (item) => !Object.keys(item).some((key) => scoreKey.test(key)),
  ),
  'coverage item has a percentage or score field',
)
ctx.ok('coverage API reports observed custom instrumentation without a score')

const summaryWithCoverage = await ctx.api('/api/summary')
ctx.assert(
  summaryWithCoverage.coverage?.items?.some(
    (item) => item.id === 'custom.spans' && item.status === 'observed',
  ),
  'summary response does not include coverage',
)
ctx.ok('summary includes additive coverage metadata')

const nPlusOneRequest = requests.items.find(
  (request) => request.route === '/api/n-plus-one',
)
const nPlusOneFixedRequest = requests.items.find(
  (request) => request.route === '/api/n-plus-one-fixed',
)
const slowDbRequest = requests.items.find(
  (request) => request.route === '/api/slow-db',
)
const repeatedFetchRequest = requests.items.find(
  (request) => request.route === '/api/repeated-fetch',
)
ctx.assert(nPlusOneRequest, 'N+1 request was not captured')
ctx.assert(nPlusOneFixedRequest, 'fixed N+1 request was not captured')
ctx.assert(slowDbRequest, 'slow DB request was not captured')
ctx.assert(repeatedFetchRequest, 'repeated fetch request was not captured')

const diagnostics = await ctx.api('/api/diagnostics?limit=100')
ctx.assert(diagnostics.format === undefined || diagnostics.engineVersion, 'diagnostics response is malformed')
ctx.assert(diagnostics.engineVersion === ctx.RELEASE_VERSION, 'diagnostics engine version mismatch')
ctx.assert(
  diagnostics.ruleSetVersion === STACKNEXT_DIAGNOSTICS_RULE_SET_VERSION,
  'diagnostics rule set version mismatch',
)
ctx.assert(diagnostics.sample.requests > 0, 'diagnostics sample has no requests')
ctx.assert(diagnostics.counts.total === diagnostics.items.length, 'diagnostics counts are inconsistent')
ctx.assert(
  !Object.keys(diagnostics).some((key) => /(percent|score)/i.test(key)),
  'diagnostics response has a percentage or score field',
)
const nPlusOneFinding = diagnostics.items.find(
  (finding) =>
    finding.ruleId === 'n-plus-one-queries' &&
    finding.traceIds.includes(nPlusOneRequest.traceId),
)
ctx.assert(nPlusOneFinding, 'N+1 diagnostic finding is missing')
ctx.assert(nPlusOneFinding.status === 'possible', 'N+1 finding status is not possible')
ctx.assert(
  nPlusOneFinding.affectedTraceCount >= 1,
  'N+1 finding has no affected trace count',
)
ctx.assert(
  nPlusOneFinding.evidence.traces.length >= 1,
  'N+1 finding has no trace occurrences',
)
ctx.assert(nPlusOneFinding.evidence.queries.length >= 5, 'N+1 finding has too little query evidence')
ctx.assert(
  nPlusOneFinding.evidence.queries.every((query) => query.sqlPreview.includes('?')),
  'N+1 SQL previews are not normalized',
)
const repeatedHttpFinding = diagnostics.items.find(
  (finding) =>
    finding.ruleId === 'repeated-external-http' &&
    finding.traceIds.includes(repeatedFetchRequest.traceId),
)
ctx.assert(repeatedHttpFinding, 'repeated HTTP diagnostic finding is missing')
ctx.assert(
  repeatedHttpFinding.affectedTraceCount >= 1,
  'repeated HTTP finding has no affected trace count',
)
ctx.assert(
  repeatedHttpFinding.evidence.spans.length >= 3,
  'repeated HTTP finding has too little span evidence',
)
ctx.assert(
  repeatedHttpFinding.evidence.measurements.some(
    (measurement) => measurement.label === 'endpoint',
  ),
  'repeated HTTP finding has no normalized endpoint',
)
const slowRequestFinding = diagnostics.items.find(
  (finding) =>
    finding.ruleId === 'slow-request' &&
    finding.traceIds.includes(slowDbRequest.traceId),
)
const slowDbFinding = diagnostics.items.find(
  (finding) =>
    finding.ruleId === 'slow-span' &&
    finding.traceIds.includes(slowDbRequest.traceId) &&
    finding.title.includes('database'),
)
ctx.assert(
  slowRequestFinding || slowDbFinding,
  'slow request or slow database span finding is missing',
)
const slowFinding = slowRequestFinding ?? slowDbFinding
ctx.assert(slowFinding.status === 'observed', 'slow finding status is not observed')
ctx.assert(
  slowFinding.evidence.contributors.length > 0,
  'slow finding has no self-time contributors',
)
ctx.assert(
  slowFinding.evidence.traces.length > 0,
  'slow finding has no trace occurrences',
)
const errorFinding = diagnostics.items.find(
  (finding) => finding.ruleId === 'error-fingerprint',
)
ctx.assert(errorFinding, 'repeated error finding is missing')
ctx.assert(errorFinding.severity === 'error', 'repeated error severity is not error')
ctx.assert(
  errorFinding.evidence.errors.length >= 2,
  'repeated error finding has too little evidence',
)
ctx.assert(
  errorFinding.affectedTraceCount >= 2,
  'repeated error finding has too few affected traces',
)
ctx.assert(
  errorFinding.evidence.traces.length >= 2,
  'repeated error finding has too few trace occurrences',
)
ctx.assert(
  errorFinding.evidence.errors.some(
    (entry) => entry.route === '/api/error' && entry.statusCode === 500,
  ),
  'repeated error evidence is missing route or status context',
)
const serializedDiagnostics = JSON.stringify(diagnostics)
for (const secret of ctx.secrets) {
  ctx.assert(
    !serializedDiagnostics.includes(secret),
    `secret ${secret} leaked into diagnostics`,
  )
}
ctx.assert(
  !serializedDiagnostics.includes('e2e-url-secret'),
  'URL query secret leaked into diagnostics',
)
ctx.ok('diagnostics API reports deterministic grouped N+1, HTTP, slow-request and error findings')

const traceDiagnostics = await ctx.api(
  `/api/diagnostics?traceId=${nPlusOneRequest.traceId}`,
)
ctx.assert(
  traceDiagnostics.items.every((finding) =>
    finding.traceIds.includes(nPlusOneRequest.traceId),
  ),
  'trace diagnostic filter returned an unrelated finding',
)
ctx.assert(
  traceDiagnostics.items.some((finding) => finding.id === nPlusOneFinding.id),
  'trace diagnostic filter omitted the N+1 finding',
)
const diagnosticDetail = await ctx.api(`/api/diagnostics/${nPlusOneFinding.id}`)
ctx.assert(
  diagnosticDetail.finding.id === nPlusOneFinding.id,
  'diagnostic detail returned the wrong finding',
)
ctx.assert(
  diagnosticDetail.finding.traceIds.length > 0 &&
    diagnosticDetail.trace?.traceId === diagnosticDetail.finding.traceIds[0],
  'diagnostic detail is missing the related trace',
)
ctx.assert(
  diagnosticDetail.finding.verification.length > 0 &&
    diagnosticDetail.finding.limitations.length > 0,
  'diagnostic detail has no verification or limitations',
)
const requestWithDiagnostics = await ctx.api(
  `/api/traces/${nPlusOneRequest.traceId}`,
)
ctx.assert(
  requestWithDiagnostics.diagnostics?.some(
    (reference) => reference.id === nPlusOneFinding.id,
  ),
  'request detail does not reference the diagnostic finding',
)
const fixedDetail = await ctx.api(`/api/traces/${nPlusOneFixedRequest.traceId}`)
ctx.assert(
  !fixedDetail.diagnostics?.some(
    (reference) => reference.ruleId === 'n-plus-one-queries',
  ),
  'batched route was incorrectly marked as N+1',
)
ctx.ok('diagnostic detail, trace filters and additive trace references agree')

const cliDiagnostics = JSON.parse(ctx.runCli(['diagnose', '--json']))
ctx.assert(
  cliDiagnostics.items.some((finding) => finding.id === nPlusOneFinding.id),
  'CLI diagnose output does not include the API finding',
)
ctx.assert(
  cliDiagnostics.counts.total === diagnostics.counts.total,
  'CLI diagnose counts differ from the collector API',
)
const cliDiagnosticDetail = JSON.parse(
  ctx.runCli(['diagnose', '--id', nPlusOneFinding.id, '--json']),
)
ctx.assert(
  cliDiagnosticDetail.finding.id === nPlusOneFinding.id,
  'CLI diagnose --id returned the wrong finding',
)
const cliDiagnosticText = ctx.runCli(['diagnose'])
ctx.assert(
  cliDiagnosticText.includes('StackNext diagnostics'),
  'CLI diagnose human output is missing its banner',
)
ctx.assert(
  cliDiagnosticText.includes('not confirmed root causes'),
  'CLI diagnose output is missing the root-cause caveat',
)
ctx.ok('CLI diagnose agrees with the collector diagnostics API')

const errors = await ctx.api('/api/errors?limit=100')
const error = errors.items.find((entry) => entry.route === '/api/error')
ctx.assert(error, 'error was not captured')
const detail = await ctx.api(`/api/errors/${error.id}`)
ctx.assert(detail.error.message.includes('[redacted]'), 'error message was not redacted')
ctx.assert(detail.error.resolvedTraceId?.length === 32, 'error is not correlated to a trace')
ctx.assert(detail.trace && detail.trace.errors.length >= 1, 'correlated trace is missing')
const serializedError = JSON.stringify(detail)
for (const secret of ctx.secrets) {
  ctx.assert(!serializedError.includes(secret), `secret ${secret} leaked into error detail`)
}
ctx.ok('error detail is redacted and correlated to a trace')

const exported = await ctx.api('/api/export')
ctx.assert(exported.format === 'stacknext-export', 'export format mismatch')
ctx.assert(exported.stats.spans > 0, 'export contains no spans')
const serializedExport = JSON.stringify(exported)
for (const secret of ctx.secrets) {
  ctx.assert(!serializedExport.includes(secret), `secret ${secret} leaked into export`)
}
ctx.ok('export API is redacted')

const status = JSON.parse(ctx.runCli(['status', '--json']))
ctx.assert(status.health.status === 'ok', 'CLI status health is not ok')
ctx.assert(status.runtime.projectName === 'stacknext-example', 'CLI runtime project mismatch')
ctx.assert(
  typeof status.health.instrumentation?.nextOtelVerbose?.enabled === 'boolean',
  'CLI status does not report NEXT_OTEL_VERBOSE state',
)
ctx.ok('CLI status --json')

const cliCoverage = JSON.parse(ctx.runCli(['coverage', '--json']))
ctx.assert(cliCoverage.sample.requests > 0, 'CLI coverage sample has no requests')
ctx.assert(
  cliCoverage.items.some(
    (item) => item.id === 'custom.server-actions' && item.status === 'observed',
  ),
  'CLI coverage does not report observed Server Actions',
)
const cliCoverageText = ctx.runCli(['coverage'])
ctx.assert(cliCoverageText.includes('StackNext coverage'), 'CLI coverage banner is missing')
ctx.assert(cliCoverageText.includes('not a score'), 'CLI coverage is missing the score caveat')
ctx.assert(
  cliCoverageText.includes('not-observed') ||
    cliCoverageText.includes('Not observed') ||
    cliCoverageText.includes('unsupported') ||
    cliCoverageText.includes('Not supported'),
  'CLI coverage does not explain missing evidence',
)
ctx.ok('CLI coverage --json and human output')

const doctor = JSON.parse(ctx.runCli(['doctor', '--json']))
ctx.assert(doctor.failures === 0, `doctor reported ${doctor.failures} failure(s)`)
ctx.ok(`CLI doctor (${doctor.warnings} warning(s))`)

const cliExport = JSON.parse(ctx.runCli(['export', '--stdout']))
ctx.assert(cliExport.format === 'stacknext-export', 'CLI export format mismatch')
for (const secret of ctx.secrets) {
  ctx.assert(
    !JSON.stringify(cliExport).includes(secret),
    `secret ${secret} leaked into CLI export`,
  )
}
ctx.ok('CLI export --stdout')
  return { slowTraceId: slow.traceId, errorId: error.id, diagnosticId: nPlusOneFinding.id }
}
