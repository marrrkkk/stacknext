export async function runRegressionChecks(ctx) {
  const captureArgs = (name) => [
    'capture',
    '--name',
    name,
    '--quiet',
    '--json',
    '--',
    'pnpm',
    'exec',
    'playwright',
    'test',
    '--workers=1',
    '--repeat-each=3',
  ]

  const baselineCapture = JSON.parse(ctx.runCli(captureArgs('e2e regression baseline')))
  ctx.assert(baselineCapture.run, 'baseline capture returned no run')
  ctx.assert(
    baselineCapture.run.status === 'completed',
    `baseline capture status is ${baselineCapture.run.status}: ${baselineCapture.run.warnings.join('; ')}`,
  )
  ctx.assert(
    baselineCapture.run.stats.scenarios === 3,
    `baseline capture has ${baselineCapture.run.stats.scenarios} scenarios, expected 3`,
  )
  ctx.assert(
    baselineCapture.run.stats.verifiedSamples === 9,
    `baseline capture has ${baselineCapture.run.stats.verifiedSamples} verified samples, expected 9`,
  )
  ctx.assert(
    baselineCapture.run.command.exitCode === 0,
    'baseline capture did not preserve the Playwright exit code',
  )
  for (const scenario of baselineCapture.run.scenarios) {
    ctx.assert(
      scenario.identity.source === 'annotation',
      `scenario ${scenario.identity.title} did not use the explicit annotation identity`,
    )
    ctx.assert(
      scenario.samples.length === 3,
      `scenario ${scenario.identity.title} has ${scenario.samples.length} samples, expected 3`,
    )
    ctx.assert(
      scenario.samples.every(
        (sample) =>
          sample.correlation.status === 'verified' &&
          sample.correlation.traces.length > 0,
      ),
      `scenario ${scenario.identity.title} has an unverified sample`,
    )
  }
  ctx.ok(
    `baseline capture verified ${baselineCapture.run.stats.verifiedSamples} Playwright samples across ${baselineCapture.run.stats.scenarios} scenarios`,
  )

  const baselineSave = JSON.parse(
    ctx.runCli([
      'baseline',
      'save',
      baselineCapture.run.id,
      '--name',
      'e2e regression baseline',
      '--json',
    ]),
  )
  ctx.assert(baselineSave.baseline?.id?.startsWith('base-'), 'baseline save returned no id')
  ctx.assert(
    baselineSave.baseline.sourceRunId === baselineCapture.run.id,
    'baseline does not reference the capture run',
  )
  ctx.ok(`baseline ${baselineSave.baseline.id} saved from run ${baselineCapture.run.id}`)

  const candidateCapture = JSON.parse(ctx.runCli(captureArgs('e2e regression candidate')))
  ctx.assert(candidateCapture.run, 'candidate capture returned no run')
  ctx.assert(
    candidateCapture.run.status === 'completed',
    `candidate capture status is ${candidateCapture.run.status}: ${candidateCapture.run.warnings.join('; ')}`,
  )
  ctx.assert(
    candidateCapture.run.stats.verifiedSamples === 9,
    `candidate capture has ${candidateCapture.run.stats.verifiedSamples} verified samples, expected 9`,
  )
  ctx.assert(
    candidateCapture.run.id !== baselineCapture.run.id,
    'baseline and candidate capture reused the same run id',
  )
  ctx.ok(`candidate capture ${candidateCapture.run.id} verified 9 samples`)

  const compareResult = JSON.parse(
    ctx.runCli([
      'compare',
      baselineSave.baseline.id,
      candidateCapture.run.id,
      '--json',
      '--min-samples',
      '3',
      '--duration-regression-ms',
      '60000',
      '--duration-regression-pct',
      '10000',
      '--duration-improvement-ms',
      '60000',
      '--duration-improvement-pct',
      '10000',
      '--count-regression-min',
      '1000',
    ]),
  )
  const comparison = compareResult.comparison
  ctx.assert(comparison?.id?.startsWith('cmp-'), 'compare command returned no comparison id')
  ctx.assert(
    comparison.baselineId === baselineSave.baseline.id &&
      comparison.candidateId === candidateCapture.run.id,
    'comparison ids do not match the saved baseline and candidate',
  )
  ctx.assert(
    comparison.environment.compatible === true,
    `comparison environments differ: ${JSON.stringify(comparison.environment.differences)}`,
  )
  ctx.assert(
    comparison.summary.scenarios === 3,
    `comparison has ${comparison.summary.scenarios} scenarios, expected 3`,
  )
  ctx.assert(
    comparison.scenarios.every(
      (scenario) =>
        scenario.baseline.verifiedSamples === 3 &&
        scenario.candidate.verifiedSamples === 3,
    ),
    'comparison scenario sample counts are incomplete',
  )
  ctx.assert(
    comparison.status === 'unchanged',
    `comparison status is ${comparison.status}: ${JSON.stringify(
      comparison.scenarios.map((scenario) => ({
        title: scenario.title,
        status: scenario.status,
        reasons: scenario.reasons,
      })),
    )}`,
  )
  ctx.assert(
    comparison.limitations.some((limitation) => limitation.includes('significance')),
    'comparison is missing the no-significance limitation',
  )
  ctx.assert(
    comparison.options.ignoreEnvironment === false,
    'comparison unexpectedly ignored the environment',
  )
  ctx.ok(`comparison ${comparison.id} is unchanged with compatible environments`)

  const runsPage = await ctx.api('/api/test-runs?limit=200')
  ctx.assert(
    runsPage.items.some((run) => run.id === baselineCapture.run.id) &&
      runsPage.items.some((run) => run.id === candidateCapture.run.id),
    'collector run list is missing a capture run',
  )
  const canonicalRun = await ctx.api(`/api/test-runs/${candidateCapture.run.id}`)
  ctx.assert(
    canonicalRun.scenarios?.length === 3,
    'collector test-run detail is missing scenarios',
  )
  const baselinesPage = await ctx.api('/api/baselines?limit=200')
  ctx.assert(
    baselinesPage.items.some((baseline) => baseline.id === baselineSave.baseline.id),
    'collector baseline list is missing the saved baseline',
  )
  const canonicalBaseline = await ctx.api(`/api/baselines/${baselineSave.baseline.id}`)
  ctx.assert(
    canonicalBaseline.sourceRunId === baselineCapture.run.id,
    'collector baseline detail has the wrong source run',
  )
  const comparisonsPage = await ctx.api('/api/comparisons?limit=200')
  ctx.assert(
    comparisonsPage.items.some((entry) => entry.id === comparison.id),
    'collector comparison list is missing the saved comparison',
  )
  const canonicalComparison = await ctx.api(`/api/comparisons/${comparison.id}`)
  ctx.assert(
    canonicalComparison.status === comparison.status &&
      canonicalComparison.summary.scenarios === 3,
    'collector comparison detail disagrees with the CLI result',
  )
  ctx.ok('collector read APIs return the persisted run, baseline and comparison')

  const cliRuns = JSON.parse(ctx.runCli(['runs', 'list', '--json', '--limit', '200']))
  ctx.assert(
    cliRuns.items.some((run) => run.id === candidateCapture.run.id),
    'CLI runs list is missing the candidate run',
  )
  const cliRun = JSON.parse(ctx.runCli(['runs', 'show', candidateCapture.run.id, '--json']))
  ctx.assert(cliRun.id === candidateCapture.run.id, 'CLI runs show returned the wrong run')
  const cliBaselines = JSON.parse(
    ctx.runCli(['baseline', 'list', '--json', '--limit', '200']),
  )
  ctx.assert(
    cliBaselines.items.some((baseline) => baseline.id === baselineSave.baseline.id),
    'CLI baseline list is missing the saved baseline',
  )
  const cliBaseline = JSON.parse(
    ctx.runCli(['baseline', 'show', baselineSave.baseline.id, '--json']),
  )
  ctx.assert(
    cliBaseline.id === baselineSave.baseline.id,
    'CLI baseline show returned the wrong baseline',
  )
  ctx.ok('CLI runs and baseline commands agree with the persisted records')

  const serialized = JSON.stringify({
    baselineCapture,
    baselineSave,
    candidateCapture,
    comparison,
    runsPage,
    canonicalRun,
    baselinesPage,
    canonicalBaseline,
    comparisonsPage,
    canonicalComparison,
  })
  for (const secret of ctx.secrets) {
    ctx.assert(
      !serialized.includes(secret),
      `secret ${secret} leaked into regression records`,
    )
  }
  ctx.ok('regression records contain no captured ctx.secrets')

  return {
    baselineRunId: baselineCapture.run.id,
    candidateRunId: candidateCapture.run.id,
    baselineId: baselineSave.baseline.id,
    comparisonId: comparison.id,
  }
}
