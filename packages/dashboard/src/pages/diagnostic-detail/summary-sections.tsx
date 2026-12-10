import type { ReactElement } from 'react'
import type {
  DiagnosticMeasurement,
  DiagnosticTraceContext,
} from '@stacknext/core'
import { Badge, Card, EmptyState, MethodBadge } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { DurationValue, RelativeTime } from '../../components/details'
import { plural } from '../../format'
import { DiagnosticMeter, isMilliseconds, numericMeasurements } from './meters'

export function WhatEvidenceShowsCard({
  detail,
  category,
  measurements,
}: {
  detail: string
  category: string
  measurements: DiagnosticMeasurement[]
}): ReactElement {
  const measurementValues = numericMeasurements(measurements)
  return (
<Card
            title="What the evidence shows"
            subtitle={detail}
            actions={<Badge tone="muted">{category}</Badge>}
          >
            <div className="stack">
              {measurements.length === 0 ? (
                <p className="muted">
                  This finding has no measurements. The evidence below is the
                  complete support available in the current sample.
                </p>
              ) : (
                <>
                  <DiagnosticMeter measurements={measurements} />
                  <dl className="key-values">
                    {measurements.map((measurement) => (
                      <div className="key-values__row" key={measurement.label}>
                        <dt>{measurement.label}</dt>
                        <dd
                          className="mono tabular"
                          title={
                            measurement.value === null
                              ? 'The rule did not compute this measurement.'
                              : undefined
                          }
                        >
                          {measurement.value === null ? (
                            <span className="muted">unmeasured</span>
                          ) : isMilliseconds(measurement) &&
                            typeof measurement.value === 'number' ? (
                            <DurationValue ms={measurement.value} />
                          ) : (
                            <>
                              {String(measurement.value)}
                              {measurement.unit ? ` ${measurement.unit}` : ''}
                            </>
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
              {measurementValues.length > 0 && (
                <p className="muted">
                  Measurements are bounded values from the current sample. They are
                  not a score, a percentile claim or a significance test.
                </p>
              )}
            </div>
          </Card>
  )
}

export function RelatedTraceCard({
  trace,
  onNavigate,
}: {
  trace: DiagnosticTraceContext | null
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<Card
            title="Related trace"
            subtitle="The latest trace referenced by this finding. The trace is context, not proof."
          >
            {trace ? (
              <div className="trace-summary">
                <div className="trace-summary__main">
                  <MethodBadge method={trace.request?.method ?? null} />
                  <div>
                    <div className="route-cell">
                      {trace.request?.route ?? trace.request?.name ?? 'Trace'}
                    </div>
                    <div className="sub-cell">
                      <RelativeTime timestamp={trace.startTime} /> ·{' '}
                      <DurationValue ms={trace.durationMs} />
                    </div>
                  </div>
                </div>
                <div className="trace-summary__stats">
                  <span>{plural(trace.spanCount, 'span')}</span>
                  <span>{plural(trace.errorCount, 'error')}</span>
                  <span>{plural(trace.databaseQueryCount, 'query', 'queries')}</span>
                </div>
                {trace.missingParentSpanIds.length > 0 && (
                  <p className="muted">
                    Missing parent spans: {trace.missingParentSpanIds.join(', ')}
                  </p>
                )}
                <div className="button-row">
                  <button
                    type="button"
                    className="button button--primary button--small"
                    onClick={() => onNavigate(`/traces/${trace.traceId}`)}
                  >
                    Open timeline <Icon name="arrow-right" size={14} />
                  </button>
                  <button
                    type="button"
                    className="button button--secondary button--small"
                    onClick={() => onNavigate(`/traces/${trace.traceId}?tab=database`)}
                  >
                    <Icon name="database" size={14} />
                    Database tab
                  </button>
                </div>
              </div>
            ) : (
              <EmptyState
                compact
                icon="traces"
                title="No related trace"
                description="The trace may have aged out of retention, or this finding is based on uncorrelated errors."
              />
            )}
          </Card>
  )
}

export function VerificationCard({ steps }: { steps: string[] }): ReactElement {
  return (
<Card
            title="Verification order"
            subtitle="Work through these checks in order before treating the finding as a cause."
          >
            <ol className="verification-list">
              {steps.map((step, index) => (
                <li key={step}>
                  <span className="verification-step">
                    <span className="verification-step__check" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Card>
  )
}
