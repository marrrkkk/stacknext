import {
  useContext,
  type ReactElement,
  type ReactNode,
} from 'react'
import { Icon } from '../Icon'
import { createPortal } from 'react-dom'

import {
  CopyButton,
} from './identity'
import {
  InfoHint,
} from './segments'
import {
  PageChromeContext,
  cx,
} from './shared'

interface BackLink {
  label: string
  onClick: () => void
  trail?: ReactNode
}
function BreadcrumbSeparator(): ReactElement {
  return <Icon name="chevron-right" size={14} className="topbar__separator" />
}

export function PageLayout({ children }: { children: ReactNode }): ReactElement {
  return <div className="page-layout">{children}</div>
}
export function PageHeader({
  eyebrow,
  eyebrowOnClick,
  title,
  description,
  info,
  actions,
  detail = false,
  back,
  detailAside,
}: {
  eyebrow?: string
  /** Turns the parent breadcrumb segment into a navigation control. */
  eyebrowOnClick?: () => void
  title: ReactNode
  description?: ReactNode
  info?: string
  actions?: ReactNode
  detail?: boolean
  back?: BackLink
  detailAside?: ReactNode
}): ReactElement {
  const chrome = useContext(PageChromeContext)

  if (detail) {
    const breadcrumb = (
      <>
        {back && (
          <>
            <button type="button" className="topbar__back" onClick={back.onClick}>
              <Icon name="chevron-left" size={14} />
              {back.label}
            </button>
            <span className="topbar__slash" aria-hidden="true">
              /
            </span>
            {back.trail && <span className="topbar__crumb mono">{back.trail}</span>}
          </>
        )}
      </>
    )
    return (
      <>
        {chrome.breadcrumb ? createPortal(breadcrumb, chrome.breadcrumb) : breadcrumb}
        <header className="page-head page-head--detail">
          <div className="page-head__main detail-head">
            <div className="detail-title-row">
              <h1 className="detail-title">{title}</h1>
              {detailAside}
            </div>
            {(eyebrow || description) && (
              <div className="detail-meta">
                {eyebrow && <span className="detail-eyebrow">{eyebrow}</span>}
                {description && <span className="meta-line">{description}</span>}
              </div>
            )}
          </div>
          {actions && <div className="page-head__actions">{actions}</div>}
        </header>
      </>
    )
  }

  const breadcrumb = (
    <>
      {eyebrow && eyebrow !== chrome.projectName && (
        <>
          {eyebrowOnClick ? (
            <button
              type="button"
              className="topbar__crumb topbar__crumb--link"
              onClick={eyebrowOnClick}
              title={`Open ${eyebrow}`}
            >
              {eyebrow}
            </button>
          ) : (
            <span className="topbar__crumb">{eyebrow}</span>
          )}
          <BreadcrumbSeparator />
        </>
      )}
      <span className="topbar__title">{title}</span>
    </>
  )

  return (
    <>
      {chrome.breadcrumb ? createPortal(breadcrumb, chrome.breadcrumb) : breadcrumb}
      <header className="page-head">
        <div className="page-head__main">
          <div className="page-head__title-row">
            <h1 className="page-head__title">{title}</h1>
            {info && (
              <InfoHint label={info}>
                {info}
              </InfoHint>
            )}
          </div>
          {description && <p className="page-head__description">{description}</p>}
        </div>
        {actions && <div className="page-head__actions">{actions}</div>}
      </header>
    </>
  )
}
interface KeyValueEntry {
  label: string
  value: ReactNode
  /** Full value or explanation shown on hover. */
  title?: string
  /** Explain an intentionally empty value instead of showing a bare dash. */
  emptyReason?: string
  /** Show a hover copy affordance for this exact value. */
  copyValue?: string
  mono?: boolean
  numeric?: boolean
}
export function KeyValue({ entries }: { entries: KeyValueEntry[] }): ReactElement {
  return (
    <dl className="key-values">
      {entries.map((entry) => {
        const empty =
          entry.value === null ||
          entry.value === undefined ||
          entry.value === '' ||
          entry.value === '—'
        return (
          <div key={entry.label} className="key-values__row">
            <dt title={entry.label}>{entry.label}</dt>
            <dd
              className={cx(
                entry.mono && 'mono',
                entry.numeric && 'numeric tabular',
              )}
              title={entry.title}
            >
              {empty ? (
                <span
                  className="muted"
                  title={entry.emptyReason ?? 'This value was not captured.'}
                >
                  —
                </span>
              ) : (
                entry.value
              )}
              {entry.copyValue && !empty && (
                <CopyButton
                  value={entry.copyValue}
                  label={`Copy ${entry.label}`}
                  small
                  iconOnly
                  className="key-values__copy"
                />
              )}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
