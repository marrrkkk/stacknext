import type { Comparison, RegressionMetric } from '@stacknext/regression'
import { Icon } from '../../components/Icon'
import { Badge } from '../../components/ui'
import { formatDuration, formatNumber, plural, truncate } from '../../format'
import { queryShapeId } from '../../sql'
import {
  REGRESSION_SEVERITY_TONE,
  REGRESSION_STATUS_TONE,
  formatMetricDelta,
} from '../RegressionScenarios'

interface MetricSummary {
  total: number
  measured: number
  unmeasured: number
  regressed: number
  improved: number
  unchanged: number
  inconclusive: number
}

export function summariseMetrics(comparison: Comparison): MetricSummary {
  const summary: MetricSummary = {
    total: 0,
    measured: 0,
    unmeasured: 0,
    regressed: 0,
    improved: 0,
    unchanged: 0,
    inconclusive: 0,
  }
  for (const scenario of comparison.scenarios) {
    for (const metric of scenario.metrics) {
      summary.total += 1
      summary[metric.status] += 1
      if (metric.unmeasured) summary.unmeasured += 1
      else summary.measured += 1
    }
  }
  return summary
}

function queryMetricShape(
  metric: RegressionMetric,
): { shapeId: string; sql: string } | null {
  const sql = metric.queryFingerprint
  if (!sql) return null
  return { shapeId: queryShapeId(sql), sql }
}

const METRIC_KIND_LABEL: Record<RegressionMetric['kind'], string> = {
  duration: 'Duration',
  count: 'Count',
  'test-status': 'Test status',
  error: 'Errors',
  finding: 'Diagnostic finding',
}

function metricLabelParts(metric: RegressionMetric): {
  kind: string
  subject: string
  shape: { shapeId: string; sql: string } | null
} {
  const shape = queryMetricShape(metric)
  if (shape) return { kind: 'Query duration', subject: shape.sql, shape }
  const split = metric.label.indexOf(': ')
  if (split > 0) {
    return {
      kind: metric.label.slice(0, split),
      subject: metric.label.slice(split + 2),
      shape: null,
    }
  }
  return {
    kind: METRIC_KIND_LABEL[metric.kind],
    subject: metric.label,
    shape: null,
  }
}

function MetricValue({
  metric,
  value,
}: {
  metric: RegressionMetric
  value: number | null
}): React.ReactElement {
  if (value === null) {
    if (metric.kind === 'duration') {
      return (
        <span
          className="unmeasured"
          title="The adapter did not measure this value. Null is never treated as zero."
        >
          unmeasured
        </span>
      )
    }
    return (
      <span className="muted" title="No value was recorded for this metric.">
        —
      </span>
    )
  }
  return (
    <span className="tabular">
      {metric.kind === 'duration' ? formatDuration(value) : formatNumber(value)}
    </span>
  )
}

export function MetricTable({
  metrics,
  onNavigate,
}: {
  metrics: RegressionMetric[]
  onNavigate: (path: string) => void
}): React.ReactElement {
  return (
    <div
      className="table-scroll"
      role="region"
      aria-label="Metric comparison"
      tabIndex={0}
    >
      <table className="table table--compact comparison-metric-table">
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">Status</th>
            <th className="numeric" scope="col">
              Baseline
            </th>
            <th className="numeric" scope="col">
              Candidate
            </th>
            <th className="numeric" scope="col">
              Delta
            </th>
          </tr>
        </thead>
        <tbody>
          {metrics.map((metric, index) => {
            const parts = metricLabelParts(metric)
            return (
              <tr key={`${metric.key}:${index}`}>
                <td>
                  <div className="metric-label">
                    <span className="metric-label__kind">{parts.kind}</span>
                    <code className="metric-label__sql" title={parts.subject}>
                      {truncate(parts.subject, 240)}
                    </code>
                    {parts.shape && (
                      <button
                        type="button"
                        className="link metric-label__link"
                        onClick={() =>
                          onNavigate(`/database/${parts.shape?.shapeId}`)
                        }
                        title="Open this normalized query shape and its executions"
                      >
                        Open query shape <Icon name="arrow-right" size={11} />
                      </button>
                    )}
                    {metric.unmeasured ? (
                      <Badge tone="warn" title={metric.note}>
                        unmeasured inputs
                      </Badge>
                    ) : (
                      <span className="metric-note">
                        {metric.note ??
                          `${plural(metric.sampleCount, 'sample')} on each side`}
                      </span>
                    )}
                  </div>
                </td>
                <td>
                  <span className="metric-status-cell">
                    <Badge tone={REGRESSION_STATUS_TONE[metric.status]}>
                      {metric.status}
                    </Badge>
                    {metric.severity !== 'none' && (
                      <Badge tone={REGRESSION_SEVERITY_TONE[metric.severity]}>
                        {metric.severity}
                      </Badge>
                    )}
                  </span>
                </td>
                <td className="numeric">
                  <MetricValue metric={metric} value={metric.baselineValue} />
                </td>
                <td className="numeric">
                  <MetricValue metric={metric} value={metric.candidateValue} />
                </td>
                <td className="numeric">
                  {metric.unmeasured ? (
                    <span className="muted">not compared</span>
                  ) : (
                    formatMetricDelta(metric)
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
