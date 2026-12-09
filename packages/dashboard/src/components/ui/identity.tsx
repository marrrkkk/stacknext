import {
  useState,
  type ReactElement,
} from 'react'
import { Icon } from '../Icon'

import {
  cx,
} from './shared'

const ID_DISPLAY_LENGTH = 12

export function shortId(value: string): string {
  return value.length > ID_DISPLAY_LENGTH
    ? `${value.slice(0, ID_DISPLAY_LENGTH)}…`
    : value
}
export function Id({
  value,
  className,
}: {
  value: string
  className?: string
}): ReactElement {
  const [copied, setCopied] = useState(false)
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1_500)
    } catch {
      // Clipboard permission can fail; the full value stays in the tooltip.
    }
  }
  return (
    <button
      type="button"
      className={cx('id-text mono muted', className)}
      title={copied ? 'Copied' : `${value} — click to copy`}
      onClick={(event) => {
        event.stopPropagation()
        void copy()
      }}
    >
      {shortId(value)}
    </button>
  )
}
export function IdLink({
  value,
  onClick,
  label = 'Open',
  className,
}: {
  value: string
  onClick: () => void
  label?: string
  className?: string
}): ReactElement {
  return (
    <button
      type="button"
      className={cx('link mono id-text', className)}
      title={`${value} — ${label.toLowerCase()}`}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
    >
      {shortId(value)}
    </button>
  )
}
export function CopyButton({
  value,
  label = 'Copy',
  className,
  small = false,
  primary = false,
  iconOnly = false,
}: {
  value: string
  label?: string
  className?: string
  small?: boolean
  primary?: boolean
  iconOnly?: boolean
}): ReactElement {
  const [copied, setCopied] = useState(false)
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1_500)
    } catch {
      // Clipboard permission can fail; select the text instead.
    }
  }
  return (
    <>
      <button
        type="button"
        className={cx(
          'button',
          primary ? 'button--primary' : 'button--secondary',
          small && 'button--small',
          iconOnly && 'button--icon',
          className,
        )}
        onClick={() => void copy()}
        aria-label={copied ? 'Copied' : label}
        title={copied ? 'Copied' : label}
      >
        <Icon name={copied ? 'check' : 'copy'} size={small ? 14 : 16} />
        {!iconOnly && (copied ? 'Copied' : label)}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? `${label}: copied to clipboard` : ''}
      </span>
    </>
  )
}
export function JsonView({ value, maxHeight }: { value: unknown; maxHeight?: number }): ReactElement {
  return (
    <pre className="json-view" style={maxHeight ? { maxHeight } : undefined}>
      {JSON.stringify(value, null, 2)}
    </pre>
  )
}
