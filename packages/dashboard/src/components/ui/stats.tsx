import {
  type ReactElement,
  type ReactNode,
} from 'react'
import { type IconName } from '../Icon'

import {
  StatusIcon,
} from './icons'
import {
  Sparkline,
} from './segments'
import {
  type StatusKind,
  cx,
} from './shared'
import {
} from './states'

export function KpiTile({
  label,
  value,
  unit,
  context,
  onClick,
  sparkline,
  sparklineTone = 'accent',
  sparklineLabels,
  status,
  ariaLabel,
  className,
}: {
  label: string
  value: string
  unit?: string | null
  context: ReactNode
  onClick: () => void
  sparkline?: number[]
  sparklineTone?: 'accent' | 'success' | 'warning' | 'danger' | 'info'
  sparklineLabels?: Array<string | undefined>
  status?: { kind: StatusKind; label: string }
  ariaLabel: string
  className?: string
}): ReactElement {
  return (
    <button
      type="button"
      className={cx('kpi', className)}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      <span className="kpi__label-row">
        <span className="kpi__label">{label}</span>
        {status && <StatusIcon status={status.kind} label={status.label} size={14} />}
      </span>
      <span className="kpi__value-row">
        <span className="kpi__value">{value}</span>
        {unit && <span className="kpi__unit">{unit}</span>}
      </span>
      <span className="kpi__context">{context}</span>
      {sparkline && sparkline.length > 0 ? (
        <Sparkline
          values={sparkline}
          tone={sparklineTone}
          height={28}
          barLabels={sparklineLabels}
          label={`${label} over the latest ${sparkline.length} requests`}
        />
      ) : (
        <span className="sparkline sparkline--empty" aria-hidden="true" />
      )}
    </button>
  )
}
export function StatCard({
  label,
  value,
  hint,
  tone = 'default',
  title,
  onClick,
  href,
  ariaLabel,
  className,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  tone?: 'default' | 'good' | 'warn' | 'bad'
  icon?: IconName
  title?: string
  onClick?: () => void
  href?: string
  ariaLabel?: string
  className?: string
}): ReactElement {
  const content = (
    <>
      <div className="stat__label">
        <span className="stat__label-text">{label}</span>
        {tone !== 'default' && (
          <span className={cx('stat__dot', `stat__dot--${tone}`)} aria-hidden="true" />
        )}
      </div>
      <div className="stat__value">{value}</div>
      {hint && (
        <div
          className="stat__hint"
          title={typeof hint === 'string' ? hint : undefined}
        >
          {hint}
        </div>
      )}
    </>
  )
  if (href) {
    return (
      <a
        className={cx('card stat stat--button', className)}
        title={title}
        href={href}
        aria-label={ariaLabel ?? `${label}: ${String(value)}`}
      >
        {content}
      </a>
    )
  }
  if (onClick) {
    return (
      <button
        type="button"
        className={cx('card stat stat--button', className)}
        title={title}
        onClick={onClick}
        aria-label={ariaLabel ?? `${label}: ${String(value)}`}
      >
        {content}
      </button>
    )
  }
  return (
    <div className={cx('card stat', className)} title={title}>
      {content}
    </div>
  )
}
export function StatStrip({
  children,
  five = false,
  three = false,
}: {
  children: ReactNode
  five?: boolean
  three?: boolean
}): ReactElement {
  return (
    <div
      className={cx(
        'stat-strip',
        five && 'stat-strip--five',
        three && 'stat-strip--three',
      )}
    >
      {children}
    </div>
  )
}
export function StatGridSkeleton({
  count = 4,
  five = false,
}: {
  count?: number
  five?: boolean
}): ReactElement {
  return (
    <div
      className={cx('stat-strip', five && 'stat-strip--five')}
      role="status"
      aria-label="Loading summary"
    >
      {Array.from({ length: count }, (_, index) => (
        <div className="card stat stat--skeleton" key={index} aria-hidden="true">
          <span className="skeleton stat-skeleton__label" />
          <span className="skeleton stat-skeleton__value" />
          <span className="skeleton stat-skeleton__hint" />
        </div>
      ))}
      <span className="sr-only">Loading summary</span>
    </div>
  )
}
