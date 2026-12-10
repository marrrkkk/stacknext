import type { ScenarioComparison } from '@stacknext/regression'
import { plural } from '../../format'
import { MetricTable } from './metrics'

export function ScenarioDetail({
  scenario,
  onNavigate,
}: {
  scenario: ScenarioComparison
  onNavigate: (path: string) => void
}): React.ReactElement {
  const changed = scenario.metrics.filter((metric) => metric.status !== 'unchanged')
  const unchanged = scenario.metrics.length - changed.length

  return (
    <div className="comparison-scenario-detail__body">
      <div className="regression-scenario__sides">
        <div>
          <span className="muted">Baseline</span>
          <strong>
            {scenario.baseline.verifiedSamples} verified / {scenario.baseline.samples}{' '}
            samples
          </strong>
          <span className="muted">
            {plural(scenario.baseline.traces, 'trace')} ·{' '}
            {plural(scenario.baseline.findings, 'finding')}
          </span>
        </div>
        <div>
          <span className="muted">Candidate</span>
          <strong>
            {scenario.candidate.verifiedSamples} verified / {scenario.candidate.samples}{' '}
            samples
          </strong>
          <span className="muted">
            {plural(scenario.candidate.traces, 'trace')} ·{' '}
            {plural(scenario.candidate.findings, 'finding')}
          </span>
        </div>
      </div>

      {scenario.reasons.length > 0 && (
        <div className="regression-reasons">
          <h4>Why this status</h4>
          <ul className="notes-list">
            {scenario.reasons.map((reason) => (
              <li key={reason} className="mono">
                {reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="regression-metrics">
        <h4>Metrics</h4>
        {scenario.metrics.length === 0 ? (
          <p className="muted">
            No metrics are computed while this scenario is inconclusive. Time-window
            guesses and fabricated zeros are never used to fill the gap.
          </p>
        ) : changed.length > 0 ? (
          <>
            <MetricTable metrics={changed} onNavigate={onNavigate} />
            {unchanged > 0 && (
              <details className="regression-metrics__all">
                <summary>
                  {plural(unchanged, 'unchanged metric')}
                </summary>
                <MetricTable
                  metrics={scenario.metrics.filter(
                    (metric) => metric.status === 'unchanged',
                  )}
                  onNavigate={onNavigate}
                />
              </details>
            )}
          </>
        ) : (
          <details className="regression-metrics__all">
            <summary>
              {plural(unchanged, 'metric')} measured as unchanged
            </summary>
            <MetricTable metrics={scenario.metrics} onNavigate={onNavigate} />
          </details>
        )}
      </div>
    </div>
  )
}
