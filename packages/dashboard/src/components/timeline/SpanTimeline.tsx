import { useMemo, useState, type ReactElement } from 'react'
import {
  SPAN_CATEGORY_LABELS,
  isStandardNextSpanType,
  type StackNextSpan,
} from '@stacknext/core'
import { formatDuration, formatTime } from '../../format'
import {
  EmptyState,
  SearchInput,
  cx,
} from '../ui'
import { DurationValue } from '../details'
import { Icon } from '../Icon'
import {
  CATEGORY_FILTERS,
  ancestorsOf,
  barTone,
  categoryOf,
  focusAdjacentRow,
  matchesCategory,
  orderedRows,
  searchableText,
  type CategoryFilter,
} from './timeline-layout'

function highlightText(value: string, query: string): React.ReactNode {
  if (!query) return value
  const index = value.toLowerCase().indexOf(query.toLowerCase())
  if (index < 0) return value
  return (
    <>
      {value.slice(0, index)}
      <mark className="timeline__match">{value.slice(index, index + query.length)}</mark>
      {value.slice(index + query.length)}
    </>
  )
}

export function SpanTimeline({
  spans,
  selectedSpanId,
  onSelect,
}: {
  spans: StackNextSpan[]
  selectedSpanId: string | null
  onSelect: (spanId: string) => void
}): ReactElement {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')

  const query = search.trim().toLowerCase()
  const filtering = query.length > 0 || category !== 'all'
  const allRows = useMemo(() => orderedRows(spans, collapsed), [collapsed, spans])
  const counts = useMemo(() => {
    const result = new Map<CategoryFilter, number>([['all', spans.length]])
    for (const filter of CATEGORY_FILTERS) {
      if (filter.key === 'all') continue
      result.set(
        filter.key,
        spans.filter((span) => matchesCategory(span, filter.key)).length,
      )
    }
    return result
  }, [spans])

  const rows = useMemo(() => {
    if (!filtering) return allRows
    const matching = new Set(
      spans
        .filter(
          (span) =>
            matchesCategory(span, category) &&
            (!query || searchableText(span).includes(query)),
        )
        .map((span) => span.spanId),
    )
    const visible = ancestorsOf(spans, matching)
    return orderedRows(spans, new Set()).filter((row) => visible.has(row.span.spanId))
  }, [allRows, category, filtering, query, spans])

  if (spans.length === 0) {
    return (
      <EmptyState
        compact
        icon="layers"
        title="No spans were captured for this trace"
        description="The trace may have been sampled without span detail, or retention removed the spans before this view loaded."
      />
    )
  }

  const start = Math.min(...spans.map((span) => span.startTime))
  const end = Math.max(...spans.map((span) => span.endTime))
  const total = Math.max(1, end - start)
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const parentIds = new Set(
    spans
      .map((span) => span.parentSpanId)
      .filter((value): value is string => Boolean(value)),
  )

  const toggle = (spanId: string): void => {
    if (filtering) return
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(spanId)) next.delete(spanId)
      else next.add(spanId)
      return next
    })
  }

  const onRowKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
    span: StackNextSpan,
    hasChildren: boolean,
    isCollapsed: boolean,
  ): void => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        focusAdjacentRow(event.currentTarget, 1)
        break
      case 'ArrowUp':
        event.preventDefault()
        focusAdjacentRow(event.currentTarget, -1)
        break
      case 'Home':
        event.preventDefault()
        focusAdjacentRow(event.currentTarget, 'first')
        break
      case 'End':
        event.preventDefault()
        focusAdjacentRow(event.currentTarget, 'last')
        break
      case 'ArrowRight':
        if (hasChildren && isCollapsed) {
          event.preventDefault()
          toggle(span.spanId)
        }
        break
      case 'ArrowLeft':
        if (hasChildren && !isCollapsed) {
          event.preventDefault()
          toggle(span.spanId)
        }
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        onSelect(span.spanId)
        break
    }
  }

  return (
    <div className="timeline">
      <div className="timeline__toolbar">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search spans…"
          label="Search spans"
        />
        <div className="timeline__filters" role="group" aria-label="Span category">
          {CATEGORY_FILTERS.map((filter) => (
            <button
              type="button"
              key={filter.key}
              className={cx(
                'timeline__filter',
                category === filter.key && 'is-active',
              )}
              aria-pressed={category === filter.key}
              onClick={() => setCategory(filter.key)}
              title={`Show ${filter.label.toLowerCase()} spans`}
            >
              {filter.label}
              <span className="timeline__count"> {counts.get(filter.key) ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="timeline__actions">
          <span className="timeline__count" aria-live="polite">
            {rows.length} of {spans.length} rows
          </span>
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={() => setCollapsed(new Set(parentIds))}
            disabled={filtering || parentIds.size === 0}
            title="Collapse every span with children"
          >
            Collapse all
          </button>
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={() => setCollapsed(new Set())}
            disabled={filtering || collapsed.size === 0}
            title="Expand every span"
          >
            Expand all
          </button>
        </div>
      </div>

      <div className="timeline__legend">
        <span>
          <i className="timeline__swatch timeline__bar--framework" /> framework
        </span>
        <span>
          <i className="timeline__swatch timeline__bar--app" /> app/custom
        </span>
        <span>
          <i className="timeline__swatch timeline__bar--database" /> database
        </span>
        <span>
          <i className="timeline__swatch timeline__bar--fetch" /> fetch
        </span>
        <span>
          <i className="timeline__swatch timeline__bar--error" /> error
        </span>
        <span className="timeline__range">
          window {formatTime(start)} → {formatTime(end)}
        </span>
      </div>

      <div className="timeline__ruler">
        <div className="timeline__axis" aria-hidden="true">
          <span />
          <div className="timeline__ticks">
            {ticks.map((tick) => (
              <span key={tick} style={{ left: `${tick * 100}%` }}>
                {formatDuration(total * tick)}
              </span>
            ))}
          </div>
          <span />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="timeline__empty">
          <EmptyState
            compact
            icon="search"
            title="No span matches these filters"
            description="Clear the search or choose All to see the full timeline."
            action={
              <button
                type="button"
                className="button button--secondary button--small"
                onClick={() => {
                  setSearch('')
                  setCategory('all')
                }}
              >
                Clear filters
              </button>
            }
          />
        </div>
      ) : (
        <div className="timeline__rows">
          <div className="timeline__grid" aria-hidden="true">
            <span />
            <div className="timeline__gridlines">
              {ticks.map((tick) => (
                <span
                  key={tick}
                  className="timeline__gridline"
                  style={{ left: `${tick * 100}%` }}
                />
              ))}
            </div>
            <span />
          </div>
          {rows.map(({ span, depth, hasChildren, collapsed: isCollapsed }) => {
            const offset = ((span.startTime - start) / total) * 100
            const width = Math.max(0.6, (span.durationMs / total) * 100)
            const selected = span.spanId === selectedSpanId
            const categoryValue = categoryOf(span)
            const verbose =
              span.nextSpanType !== undefined && !isStandardNextSpanType(span.nextSpanType)
            const displayName = span.nextSpanName ?? span.name
            const matching =
              !filtering ||
              (matchesCategory(span, category) &&
                (!query || searchableText(span).includes(query)))
            return (
              <div
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                aria-label={`${displayName}, ${SPAN_CATEGORY_LABELS[categoryValue]}, ${formatDuration(span.durationMs)}, ${span.status}`}
                key={span.spanId}
                className={cx(
                  'timeline__row',
                  selected && 'timeline__row--selected',
                  filtering && !matching && 'timeline__row--dimmed',
                )}
                onClick={() => onSelect(span.spanId)}
                onKeyDown={(event) =>
                  onRowKeyDown(event, span, hasChildren, isCollapsed)
                }
              >
                <span className="timeline__name" style={{ paddingLeft: `${depth * 12}px` }}>
                  {hasChildren ? (
                    <button
                      type="button"
                      className="timeline__toggle"
                      aria-label={
                        isCollapsed ? 'Expand span children' : 'Collapse span children'
                      }
                      aria-expanded={!isCollapsed}
                      disabled={filtering}
                      tabIndex={-1}
                      onClick={(event) => {
                        event.stopPropagation()
                        toggle(span.spanId)
                      }}
                    >
                      <Icon name={isCollapsed ? 'chevron-right' : 'chevron-down'} size={14} />
                    </button>
                  ) : (
                    depth > 0 && (
                      <span className="timeline__branch" aria-hidden="true">
                        └
                      </span>
                    )
                  )}
                  <span
                    className="timeline__name-text"
                    title={[
                      span.name,
                      span.nextSpanType,
                      span.nextRoute ? `route ${span.nextRoute}` : undefined,
                      span.spanId,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    {highlightText(displayName, query)}
                  </span>
                  <span className="timeline__category">
                    {SPAN_CATEGORY_LABELS[categoryValue]}
                  </span>
                  {verbose && <span className="timeline__verbose">verbose</span>}
                  {span.status === 'error' && (
                    <Icon name="errors" size={12} className="timeline__error-icon" />
                  )}
                </span>
                <span className="timeline__track">
                  <span
                    className={cx('timeline__bar', barTone(span))}
                    style={{ left: `${offset}%`, width: `${width}%` }}
                  />
                </span>
                <span className="timeline__duration">
                  <DurationValue ms={span.durationMs} />
                </span>
              </div>
            )
          })}
        </div>
      )}
      <div className="timeline__kbd-hint">
        <span>↑ ↓ move</span>
        <span>← → collapse/expand</span>
        <span>Enter select</span>
        <span>Home/End jump</span>
      </div>
      <p className="muted timeline__note">
        Span durations overlap. The trace window spans first start to last end and is not a
        sum of span durations. Durations are measured by OpenTelemetry; they are not a
        significance claim.
      </p>
    </div>
  )
}
