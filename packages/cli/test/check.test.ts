import { describe, expect, it } from 'vitest'
import { comparisonOptionsFrom, verdictFromComparison } from '../src/commands/check.js'
import { baselineRecord, completedRun, comparisonRecord } from './regression-fixtures.js'

function comparison(status: 'improved' | 'regressed' | 'unchanged' | 'inconclusive') {
  const run = completedRun()
  return comparisonRecord(baselineRecord(run), run, {
    status,
    scenarios: [
      {
        scenarioId: 'scn-5555555555555555',
        title: 'N+1 scenario',
        file: 'tests/example.spec.ts',
        project: 'chromium',
        status,
        severity: 'none',
        reasons: [],
        metrics: [
          {
            key: 'scenario:queries',
            label: 'Queries per sample',
            kind: 'count',
            status: status === 'improved' ? 'improved' : 'unchanged',
            severity: 'none',
            baselineValue: 48,
            candidateValue: 2,
            delta: -46,
            percent: -95.8,
            sampleCount: 3,
          },
          {
            key: 'scenario:duration',
            label: 'Scenario request duration',
            kind: 'duration',
            status: 'unchanged',
            severity: 'none',
            baselineValue: 840,
            candidateValue: 60,
            delta: -780,
            percent: -92.9,
            sampleCount: 3,
          },
        ],
        baseline: { samples: 3, verifiedSamples: 3, incompleteSamples: 0, traces: 3, findings: 1 },
        candidate: { samples: 3, verifiedSamples: 3, incompleteSamples: 0, traces: 3, findings: 0 },
      },
    ],
  })
}

describe('verdictFromComparison', () => {
  it('maps improved to verified and keeps the raw comparison status', () => {
    const verdict = verdictFromComparison(comparison('improved'))
    expect(verdict.status).toBe('verified')
    expect(verdict.comparisonStatus).toBe('improved')
    expect(verdict.headline).toContain('improved')
    expect(verdict.changes.some((change) => change.key === 'scenario:queries')).toBe(true)
    expect(verdict.changes[0]?.baselineValue).toBe(48)
    expect(verdict.changes[0]?.candidateValue).toBe(2)
  })

  it('maps regressed to failed', () => {
    const verdict = verdictFromComparison(comparison('regressed'))
    expect(verdict.status).toBe('failed')
    expect(verdict.headline).toContain('Failed')
  })

  it('never upgrades inconclusive to a pass', () => {
    const verdict = verdictFromComparison(comparison('inconclusive'))
    expect(verdict.status).toBe('inconclusive')
    expect(verdict.comparisonStatus).toBe('inconclusive')
    expect(verdict.limitations.some((line) => line.includes('not proof of a cause'))).toBe(true)
  })

  it('maps unchanged to verified with no regression', () => {
    expect(verdictFromComparison(comparison('unchanged')).status).toBe('verified')
  })

  it('includes span-level regressed drivers in the failed verdict changes', () => {
    const base = comparison('regressed')
    const scenario = base.scenarios[0]
    if (!scenario) throw new Error('missing scenario')
    const spanMetric = {
      key: 'span:GET|/|GET:framework|internal|AppRender.getBodyResult||render route (app) /[locale]',
      label: 'Span duration: GET|/|GET',
      kind: 'duration' as const,
      status: 'regressed' as const,
      severity: 'low' as const,
      baselineValue: 138.63,
      candidateValue: 172.524,
      delta: 33.894,
      percent: 24.5,
      sampleCount: 3,
    }
    const verdict = verdictFromComparison({
      ...base,
      scenarios: [{ ...scenario, metrics: [...scenario.metrics, spanMetric] }],
    })
    expect(verdict.status).toBe('failed')
    expect(verdict.changes[0]?.key).toBe(spanMetric.key)
    expect(verdict.changes[0]?.status).toBe('regressed')
  })
})

describe('comparisonOptionsFrom', () => {
  it('accepts fractional regression percentages like compare does', () => {
    const options = comparisonOptionsFrom({ durationRegressionPct: '20.5' })
    expect(options.durationRegressionPct).toBe(20.5)
  })

  it('uses schema-valid defaults', () => {
    const options = comparisonOptionsFrom({})
    expect(options.minSamples).toBe(3)
    expect(options.countRegressionMin).toBe(1)
  })

  it('rejects zero or out-of-range sample and count thresholds', () => {
    expect(() => comparisonOptionsFrom({ minSamples: '0' })).toThrow(/min-samples/)
    expect(() => comparisonOptionsFrom({ countRegressionMin: '0' })).toThrow(/count-regression-min/)
    expect(() => comparisonOptionsFrom({ minSamples: '101' })).toThrow(/min-samples/)
  })

  it('rejects non-numeric input', () => {
    expect(() => comparisonOptionsFrom({ durationRegressionPct: 'abc' })).toThrow(
      /duration-regression-pct/,
    )
  })
})

describe('check --no-save contract', () => {
  it('Commander exposes --no-save as options.save === false', async () => {
    const { Command } = await import('commander')
    const program = new Command()
    program.option('--no-save', 'do not persist')
    program.parse(['node', 'x', '--no-save'], { from: 'node' })
    expect(program.opts().save).toBe(false)
    expect(program.opts().noSave).toBeUndefined()
  })
})
