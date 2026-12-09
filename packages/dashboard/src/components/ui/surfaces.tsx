import {
  type ReactElement,
  type ReactNode,
} from 'react'
import { Icon, type IconName } from '../Icon'

import {
  KeyValue,
} from './page'
import {
  type Tone,
  cx,
} from './shared'

export function Card({
  children,
  title,
  subtitle,
  meta,
  actions,
  footer,
  className,
  bodyClassName,
  padded = true,
}: {
  children: ReactNode
  title?: ReactNode
  subtitle?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  className?: string
  bodyClassName?: string
  padded?: boolean
}): ReactElement {
  return (
    <section className={cx('card', className)}>
      {(title || actions) && (
        <header className="card__header">
          <div className="card__heading">
            <div className="card__title-row">
              {title && <h2 className="card__title">{title}</h2>}
              {meta && <span className="card__meta">{meta}</span>}
            </div>
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="card__actions">{actions}</div>}
        </header>
      )}
      <div
        className={cx('card__body', !padded && 'card__body--flush', bodyClassName)}
      >
        {children}
      </div>
      {footer && <footer className="card__footer">{footer}</footer>}
    </section>
  )
}
export function IconButton({
  icon,
  label,
  onClick,
  busy = false,
  disabled = false,
  pressed,
  className,
  iconClassName,
}: {
  icon: IconName
  label: string
  onClick?: () => void
  busy?: boolean
  disabled?: boolean
  pressed?: boolean
  className?: string
  iconClassName?: string
}): ReactElement {
  return (
    <button
      type="button"
      className={cx('icon-button', className)}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-busy={busy || undefined}
      aria-pressed={pressed}
      disabled={disabled}
    >
      <Icon
        name={icon}
        size={14}
        className={cx(busy && 'icon-button__spin', iconClassName)}
      />
    </button>
  )
}
export function Banner({
  tone = 'muted',
  icon,
  title,
  role,
  children,
}: {
  tone?: Tone
  icon?: IconName
  title?: ReactNode
  role?: 'note' | 'alert'
  children: ReactNode
}): ReactElement {
  return (
    <div className={cx('banner', `banner--${tone}`)} role={role}>
      {icon && <Icon name={icon} size={16} className="banner__icon" />}
      <div className="banner__body">
        {title && <div className="banner__title">{title}</div>}
        <div className="banner__text">{children}</div>
      </div>
    </div>
  )
}
export function PropertiesRail({ children }: { children: ReactNode }): ReactElement {
  return <aside className="properties-rail">{children}</aside>
}
export function PropertySection({
  title,
  description,
  entries,
  code,
  children,
}: {
  title: string
  description?: ReactNode
  entries?: Array<{ label: string; value: ReactNode }>
  code?: string
  children?: ReactNode
}): ReactElement {
  return (
    <section className="card">
      <header className="card__header">
        <div className="card__heading">
          <h2 className="card__title">{title}</h2>
        </div>
      </header>
      <div className="card__body">
        <div className="stack">
          {description && <p className="muted">{description}</p>}
          {entries && <KeyValue entries={entries} />}
          {code && <pre className="code-block code-block--scroll">{code}</pre>}
          {children}
        </div>
      </div>
    </section>
  )
}
