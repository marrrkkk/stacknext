import {
  type ReactElement,
  type ReactNode,
} from 'react'

import {
  type Tone,
  cx,
} from './shared'

export function Badge({
  children,
  tone = 'muted',
  className,
  title,
}: {
  children: ReactNode
  tone?: Tone
  className?: string
  title?: string
}): ReactElement {
  return (
    <span className={cx('chip', `chip--${tone}`, className)} title={title}>
      <span className="chip__dot" aria-hidden="true" />
      <span className="chip__label">{children}</span>
    </span>
  )
}
export function MethodBadge({ method }: { method: string | null | undefined }): ReactElement {
  const label = method ?? '—'
  return <span className="method">{label}</span>
}
export function StatusCodeBadge({
  code,
  failed = false,
}: {
  code: number | null | undefined
  failed?: boolean
}): ReactElement {
  const tone =
    code === null || code === undefined
      ? failed
        ? 'danger'
        : 'muted'
      : code >= 500
        ? 'danger'
        : code >= 400
          ? 'warning'
          : 'muted'
  return (
    <span className={cx('status-code', `status-code--${tone}`)}>
      {code ?? (failed ? 'ERR' : '—')}
    </span>
  )
}
export function StatusDot({
  status,
}: {
  status: 'live' | 'reconnecting' | 'connecting' | 'offline'
}): ReactElement {
  return <span className={cx('status-dot', `status-dot--${status}`)} aria-label={status} />
}
