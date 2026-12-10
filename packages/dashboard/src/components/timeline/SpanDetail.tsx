import type { ReactElement } from 'react'
import {
  SPAN_CATEGORY_LABELS,
  isStandardNextSpanType,
  type StackNextSpan,
} from '@stacknext/core'
import { formatAbsolute, formatDuration } from '../../format'
import { Badge, CopyButton, KeyValue, StatusCodeBadge } from '../ui'
import { DurationValue, RelativeTime } from '../details'
import { Icon } from '../Icon'
import { categoryOf } from './timeline-layout'

export function SpanDetail({
  span,
  parentInTrace = false,
  traceStart,
  onSelectSpan,
}: {
  span: StackNextSpan
  parentInTrace?: boolean
  traceStart?: number
  onSelectSpan?: (spanId: string) => void
}): ReactElement {
  const category = categoryOf(span)
  const verbose =
    span.nextSpanType !== undefined && !isStandardNextSpanType(span.nextSpanType)
  const displayName = span.nextSpanName ?? span.name
  const attributeCount = Object.keys(span.attributes).length
  const offset =
    traceStart === undefined ? null : Math.max(0, span.startTime - traceStart)

  return (
    <div className="span-detail">
      <div className="span-detail__header">
        <span className="span-detail__label">Selected span</span>
        <StatusCodeBadge code={span.statusCode} failed={span.status === 'error'} />
      </div>
      <h3>{displayName}</h3>
      <div className="span-detail__badges">
        <Badge tone="accent">{SPAN_CATEGORY_LABELS[category]}</Badge>
        <Badge tone={span.status === 'error' ? 'bad' : 'muted'}>{span.status}</Badge>
        {verbose && <Badge tone="warn">verbose only</Badge>}
        {span.nextRsc && <Badge tone="muted">RSC</Badge>}
      </div>
      <div className="button-row span-detail__actions">
        {span.parentSpanId && parentInTrace && onSelectSpan && (
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={() => onSelectSpan(span.parentSpanId as string)}
            title={span.parentSpanId}
          >
            <Icon name="chevron-left" size={14} /> Parent span
          </button>
        )}
        <CopyButton value={span.spanId} label="Copy span id" small />
      </div>

      <h4 className="span-detail__section">Identity</h4>
      <KeyValue
        entries={[
          { label: 'Category', value: SPAN_CATEGORY_LABELS[category] },
          { label: 'Kind', value: span.kind },
          { label: 'Status', value: span.status },
          {
            label: 'Span ID',
            value: <span className="mono">{span.spanId}</span>,
            copyValue: span.spanId,
          },
          {
            label: 'Parent',
            value: span.parentSpanId ? (
              <span className="mono">{span.parentSpanId}</span>
            ) : null,
            emptyReason: 'This is a root span; no parent was captured.',
          },
          { label: 'Service', value: span.serviceName },
        ]}
      />

      <h4 className="span-detail__section">Timing</h4>
      <KeyValue
        entries={[
          {
            label: 'Duration',
            value: <DurationValue ms={span.durationMs} />,
            numeric: true,
          },
          {
            label: 'Started',
            value: <RelativeTime timestamp={span.startTime} />,
            title: formatAbsolute(span.startTime),
          },
          {
            label: 'Ended',
            value: <RelativeTime timestamp={span.endTime} />,
            title: formatAbsolute(span.endTime),
          },
          {
            label: 'Window offset',
            value:
              offset === null ? (
                <span className="unmeasured">not recorded</span>
              ) : (
                <span className="tabular">+{formatDuration(offset)}</span>
              ),
            title:
              'Offset from the first span start. The timeline uses the same relative scale.',
          },
        ]}
      />

      {(span.nextSpanType ||
        span.nextSpanName ||
        span.nextRoute ||
        span.nextPage ||
        span.nextSegment ||
        span.nextRsc !== undefined ||
        span.route ||
        span.method ||
        span.statusCode !== undefined) && (
        <>
          <h4 className="span-detail__section">Next.js context</h4>
          <KeyValue
            entries={[
              {
                label: 'Type',
                value: span.nextSpanType ? (
                  <span className="mono">{span.nextSpanType}</span>
                ) : null,
                emptyReason: 'No documented next.* span type was attached.',
              },
              {
                label: 'Name',
                value: span.nextSpanName ? (
                  <span className="mono">{span.nextSpanName}</span>
                ) : null,
                emptyReason: 'Next.js did not attach a separate span name.',
              },
              {
                label: 'Route',
                value: (span.nextRoute ?? span.route) ? (
                  <span className="mono">{span.nextRoute ?? span.route}</span>
                ) : null,
                emptyReason: 'No route attribute was captured.',
              },
              {
                label: 'Page',
                value: span.nextPage ? (
                  <span className="mono">{span.nextPage}</span>
                ) : null,
                emptyReason: 'No App Router page attribute was captured.',
              },
              {
                label: 'Segment',
                value: span.nextSegment ? (
                  <span className="mono">{span.nextSegment}</span>
                ) : null,
                emptyReason: 'No App Router segment attribute was captured.',
              },
              {
                label: 'RSC render',
                value:
                  span.nextRsc === undefined ? null : span.nextRsc ? 'yes' : 'no',
                emptyReason: 'Next.js did not mark this span as an RSC render.',
              },
              {
                label: 'Method',
                value: span.method ?? null,
                emptyReason: 'No HTTP method was captured on this span.',
              },
              {
                label: 'HTTP status',
                value:
                  span.statusCode === undefined ? null : String(span.statusCode),
                emptyReason: 'No HTTP status code was captured on this span.',
              },
            ]}
          />
        </>
      )}

      {span.statusMessage && (
        <>
          <h4 className="span-detail__section">Status message</h4>
          <p className="muted">{span.statusMessage}</p>
        </>
      )}

      <details className="disclosure" open={attributeCount > 0 && attributeCount <= 8}>
        <summary>Attributes ({attributeCount})</summary>
        {attributeCount === 0 ? (
          <p className="muted">No attributes were captured on this span.</p>
        ) : (
          <pre className="json-view" style={{ maxHeight: 320 }}>
            {JSON.stringify(span.attributes, null, 2)}
          </pre>
        )}
      </details>
      {span.events.length > 0 && (
        <details className="disclosure">
          <summary>Events ({span.events.length})</summary>
          <pre className="json-view" style={{ maxHeight: 260 }}>
            {JSON.stringify(span.events, null, 2)}
          </pre>
        </details>
      )}
      <details className="disclosure">
        <summary>Resource</summary>
        <pre className="json-view" style={{ maxHeight: 200 }}>
          {JSON.stringify(span.resource, null, 2)}
        </pre>
      </details>
    </div>
  )
}
