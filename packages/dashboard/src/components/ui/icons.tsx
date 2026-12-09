import {
  type ReactElement,
  type ReactNode,
} from 'react'

import {
  type StatusKind,
  cx,
} from './shared'

const STATUS_LABEL: Record<StatusKind, string> = {
  observed: 'Observed',
  'not-observed': 'Not observed',
  unknown: 'Unknown',
  unsupported: 'Unsupported',
  active: 'Active',
  configured: 'Configured',
  error: 'Error',
  warning: 'Warning',
  info: 'Info',
  neutral: 'Neutral',
}

/**
 * Shape carries the status as well as colour: check = observed, hollow = not
 * observed, dashed = unknown, slash = unsupported, filled alert shapes for
 * severity. The label is available to assistive tech and on hover.
 */

export function StatusIcon({
  status,
  label,
  size = 14,
  className,
}: {
  status: StatusKind
  label?: string
  size?: number
  className?: string
}): ReactElement {
  const accessibleLabel = label ?? STATUS_LABEL[status]
  let glyph: ReactNode
  switch (status) {
    case 'observed':
      glyph = (
        <>
          <circle cx="8" cy="8" r="6.6" fill="currentColor" />
          <path
            d="m4.9 8.15 2.05 2.05 4.2-4.4"
            fill="none"
            stroke="var(--status-knockout)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )
      break
    case 'not-observed':
      glyph = (
        <circle
          cx="8"
          cy="8"
          r="5.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        />
      )
      break
    case 'unknown':
      glyph = (
        <circle
          cx="8"
          cy="8"
          r="5.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeDasharray="2.1 2.1"
        />
      )
      break
    case 'unsupported':
      glyph = (
        <>
          <circle
            cx="8"
            cy="8"
            r="5.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path d="M4.5 11.5 11.5 4.5" stroke="currentColor" strokeWidth="1.5" />
        </>
      )
      break
    case 'active':
      glyph = (
        <>
          <circle
            cx="8"
            cy="8"
            r="5.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="8" cy="8" r="2" fill="currentColor" />
        </>
      )
      break
    case 'configured':
      glyph = (
        <>
          <circle
            cx="8"
            cy="8"
            r="5.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M5.8 8h4.4"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </>
      )
      break
    case 'error':
      glyph = (
        <>
          <circle cx="8" cy="8" r="6.6" fill="currentColor" />
          <path
            d="M8 4.3v4.5"
            stroke="var(--status-knockout)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="8" cy="11.6" r="0.9" fill="var(--status-knockout)" />
        </>
      )
      break
    case 'warning':
      glyph = (
        <>
          <path d="M8 1.7 14.8 13.8H1.2L8 1.7Z" fill="currentColor" />
          <path
            d="M8 5.4v4"
            stroke="var(--status-knockout)"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="8" cy="11.7" r="0.8" fill="var(--status-knockout)" />
        </>
      )
      break
    case 'info':
      glyph = (
        <>
          <circle cx="8" cy="8" r="6.6" fill="currentColor" />
          <path
            d="M8 7.1v4.6"
            stroke="var(--status-knockout)"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="8" cy="4.9" r="0.85" fill="var(--status-knockout)" />
        </>
      )
      break
    default:
      glyph = <circle cx="8" cy="8" r="4.2" fill="currentColor" />
  }

  return (
    <span
      className={cx('status-icon', `status-icon--${status}`, className)}
      role="img"
      aria-label={accessibleLabel}
      title={accessibleLabel}
    >
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        {glyph}
      </svg>
    </span>
  )
}
