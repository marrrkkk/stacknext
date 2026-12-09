import type {
  DiagnosticMeasurement,
  DiagnosticSpanEvidence,
  DiagnosticSeverity,
  DiagnosticStatus,
  DiagnosticTraceContext,
} from '@stacknext/core'
import { DurationValue, Meter } from '../../components/details'
import { formatDuration, truncate } from '../../format'
import type { Tone } from '../../components/ui'

export const SEVERITY_TONE: Record<DiagnosticSeverity, Tone> = {
  error: 'bad',
  warning: 'warn',
  info: 'accent',
}

export const STATUS_TONE: Record<DiagnosticStatus, Tone> = {
  observed: 'good',
  possible: 'warn',
  'insufficient-evidence': 'muted',
}

export function numericMeasurements(
  measurements: DiagnosticMeasurement[],
): Array<DiagnosticMeasurement & { value: number }> {
  return measurements.filter(
    (measurement): measurement is DiagnosticMeasurement & { value: number } =>
      typeof measurement.value === 'number' && Number.isFinite(measurement.value),
  )
}

export function isMilliseconds(measurement: DiagnosticMeasurement): boolean {
  return (measurement.unit ?? '').toLowerCase() === 'ms'
}

function isThreshold(measurement: DiagnosticMeasurement): boolean {
  return /threshold|limit|budget|target/i.test(measurement.label)
}

export function DiagnosticMeter({
  measurements,
}: {
  measurements: DiagnosticMeasurement[]
}): React.ReactElement | null {
  const ms = numericMeasurements(measurements).filter(isMilliseconds)
  const threshold = ms.find(isThreshold)
  const primary = ms.find((measurement) => measurement !== threshold)
  if (!threshold || !primary) return null
  return (
    <Meter
      value={primary.value}
      max={Math.max(primary.value, threshold.value)}
      threshold={threshold.value}
      label={primary.label}
      valueLabel={`${formatDuration(primary.value)} · threshold ${formatDuration(threshold.value)}`}
    />
  )
}

export function PositionStrip({
  trace,
  spans,
}: {
  trace: DiagnosticTraceContext
  spans: DiagnosticSpanEvidence[]
}): React.ReactElement | null {
  const byId = new Map(trace.spans.map((span) => [span.spanId, span]))
  const total = Math.max(1, trace.endTime - trace.startTime)
  const rows = spans
    .map((evidence) => {
      const span = byId.get(evidence.spanId)
      if (!span) return null
      const left = Math.max(0, Math.min(100, ((span.startTime - trace.startTime) / total) * 100))
      const width = Math.max(0.8, Math.min(100 - left, (span.durationMs / total) * 100))
      return { evidence, span, left, width }
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
  if (rows.length === 0) return null
  return (
    <div className="position-strip">
      <div className="evidence-group__head">
        <span>Position in the trace window</span>
        <span className="muted">wall-clock offset from the first span start</span>
      </div>
      {rows.slice(0, 6).map(({ evidence, span, left, width }) => (
        <div className="position-strip" key={`${evidence.traceId}:${evidence.spanId}`}>
          <div className="position-strip__bar">
            <span
              className="position-strip__segment position-strip__segment--match"
              style={{ marginLeft: `${left}%`, width: `${width}%` }}
              title={`${span.name} · ${formatDuration(span.durationMs)}`}
            />
          </div>
          <div className="position-strip__labels">
            <span className="mono" title={span.spanId}>
              {truncate(span.name, 60)}
            </span>
            <span>
              +{formatDuration(Math.max(0, span.startTime - trace.startTime))} ·{' '}
              <DurationValue ms={span.durationMs} />
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
