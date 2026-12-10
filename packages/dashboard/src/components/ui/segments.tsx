import {
  type ReactElement,
  type ReactNode,
} from 'react'
import { Icon } from '../Icon'

import {
  cx,
} from './shared'

export interface Segment {
  key: string
  label: string
  count: number
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'muted' | 'accent'
}

/**
 * One proportional status bar plus clickable legend counts. Both the bar
 * segments and the legend filter the list below through the same handler.
 */
export function SegmentBar({
  segments,
  activeKey,
  onSelect,
  label,
}: {
  segments: Segment[]
  activeKey: string | null
  onSelect: (key: string | null) => void
  label: string
}): ReactElement {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0)
  const visible = segments.filter((segment) => segment.count > 0)
  return (
    <div className="segment-summary">
      <div className="segment-bar" role="group" aria-label={label}>
        {visible.map((segment) => (
          <button
            type="button"
            key={segment.key}
            className={cx(
              'segment-bar__segment',
              `segment--${segment.tone}`,
              activeKey === segment.key && 'is-active',
            )}
            style={{ flexGrow: segment.count }}
            aria-label={`${segment.count} ${segment.label}`}
            aria-pressed={activeKey === segment.key}
            onClick={() => onSelect(activeKey === segment.key ? null : segment.key)}
          >
            <span className="segment-bar__fill" aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className="segment-legend">
        {visible.map((segment) => (
          <button
            type="button"
            key={segment.key}
            className={cx(
              'segment-legend__item',
              activeKey === segment.key && 'is-active',
            )}
            aria-pressed={activeKey === segment.key}
            onClick={() => onSelect(activeKey === segment.key ? null : segment.key)}
          >
            <span
              className={cx('segment-legend__mark', `segment--${segment.tone}`)}
              aria-hidden="true"
            />
            <span className="segment-legend__count">{segment.count}</span>
            <span>{segment.label}</span>
          </button>
        ))}
        <span className="segment-legend__total">of {total}</span>
      </div>
    </div>
  )
}
interface ListRowProps {
  leading?: ReactNode
  primary: ReactNode
  secondary?: ReactNode
  meta?: ReactNode
  /** Trailing affordance. Pass reserveChevron when no glyph should render. */
  chevron?: ReactNode
  reserveChevron?: boolean
  onClick?: () => void
  ariaLabel?: string
  title?: string
  expanded?: boolean
  className?: string
  /** Clamp the secondary line to one or two lines. */
  secondaryLines?: 1 | 2
}
export function ListRow({
  leading,
  primary,
  secondary,
  meta,
  chevron,
  reserveChevron = false,
  onClick,
  ariaLabel,
  title,
  expanded,
  className,
  secondaryLines = 1,
}: ListRowProps): ReactElement {
  return (
    <button
      type="button"
      className={cx(
        'list-row',
        secondaryLines === 2 && 'list-row--two-line',
        (chevron != null || reserveChevron) && 'list-row--has-chevron',
        className,
      )}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={expanded}
      title={title}
    >
      {leading && <span className="list-row__leading">{leading}</span>}
      <span className="list-row__text">
        <span className="list-row__primary">{primary}</span>
        {secondary && (
          <span
            className={cx(
              'list-row__secondary',
              secondaryLines === 2 && 'list-row__secondary--clamp-2',
            )}
          >
            {secondary}
          </span>
        )}
      </span>
      {meta && <span className="list-row__meta">{meta}</span>}
      {(chevron || reserveChevron) && (
        <span className="list-row__chevron" aria-hidden="true">
          {chevron}
        </span>
      )}
    </button>
  )
}
export function Sparkline({
  values,
  tone = 'accent',
  height = 28,
  label = 'Recent trend',
  barLabels,
}: {
  values: number[]
  tone?: 'accent' | 'success' | 'warning' | 'danger' | 'info'
  height?: number
  label?: string
  barLabels?: Array<string | undefined>
}): ReactElement {
  const finite = values.filter((value) => Number.isFinite(value))
  const max = Math.max(1, ...finite.map((value) => Math.abs(value)))
  const hasPositive = values.some((value) => Number.isFinite(value) && value > 0)
  return (
    <span
      className={cx('sparkline', `sparkline--${tone}`)}
      style={{ height }}
      role="img"
      aria-label={label}
    >
      {hasPositive ? (
        values.map((value, index) => (
          <span
            key={index}
            className={cx('sparkline__bar', value <= 0 && 'sparkline__bar--zero')}
            style={{
              height: value > 0 ? `${Math.max(8, (value / max) * 100)}%` : '2px',
            }}
            title={barLabels?.[index]}
          />
        ))
      ) : (
        <span
          className="sparkline__bar sparkline__bar--zero"
          style={{ height: '2px' }}
          title={barLabels?.[0]}
        />
      )}
    </span>
  )
}
export function InfoHint({
  label,
  children,
}: {
  label: string
  children: ReactNode
}): ReactElement {
  return (
    <span className="info-hint" title={label} aria-label={label} role="img">
      <Icon name="info" size={12} />
      <span className="sr-only">{children}</span>
    </span>
  )
}
