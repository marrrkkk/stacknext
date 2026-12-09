import type { ReactElement, RefObject } from 'react'
import type { HealthResponse } from '@stacknext/core'
import { BrandMark } from '../components/BrandMark'
import { Icon } from '../components/Icon'
import { cx, StatusDot } from '../components/ui'
import { formatRelative } from '../format'
import { ConnectionFooter } from './chrome'
import { NAV_GROUPS, THEME_ICON } from './nav'
import type { Theme } from '../hooks'

interface SidebarProps {
  sidebarIsCollapsed: boolean
  projectName: string
  path: string
  regressionOpen: boolean
  onToggleRegression: () => void
  errorCount: number
  unseenErrors: boolean
  navigate: (path: string) => void
  expandSidebar: () => void
  collapseSidebar: () => void
  closeSidebar: () => void
  expandButtonRef: RefObject<HTMLButtonElement | null>
  collapseButtonRef: RefObject<HTMLButtonElement | null>
  closeButtonRef: RefObject<HTMLButtonElement | null>
  liveStatus: 'connecting' | 'live' | 'reconnecting'
  lastEventAt: number | null
  pageHealth: HealthResponse | null
  theme: Theme
  cycleTheme: () => void
}

export function Sidebar({
  sidebarIsCollapsed,
  projectName,
  path,
  regressionOpen,
  onToggleRegression,
  errorCount,
  unseenErrors,
  navigate,
  expandSidebar,
  collapseSidebar,
  closeSidebar,
  expandButtonRef,
  collapseButtonRef,
  closeButtonRef,
  liveStatus,
  lastEventAt,
  pageHealth,
  theme,
  cycleTheme,
}: SidebarProps): ReactElement {
  return (
<aside className="sidebar" id="app-sidebar">
<div className="sidebar__brand">
  {sidebarIsCollapsed ? (
    <button
      type="button"
      className="sidebar__expand button button--ghost button--icon button--compact"
      onClick={expandSidebar}
      aria-label="Expand sidebar"
      aria-expanded={false}
      aria-controls="app-sidebar"
      title="Expand sidebar"
      ref={expandButtonRef}
    >
      <Icon name="panel-left" size={18} />
    </button>
  ) : (
    <button
      type="button"
      className="sidebar__logo"
      onClick={() => navigate('/')}
      aria-label="StackNext overview"
    >
      <span className="logo-mark">
        <BrandMark size={20} />
      </span>
      <span className="sidebar__brand-text">
        <span className="sidebar__brand-name">StackNext</span>
        <span className="sidebar__brand-sub">{projectName}</span>
      </span>
    </button>
  )}
  <div className="sidebar__brand-actions">
    <button
      type="button"
      className="sidebar__collapse button button--ghost button--icon button--compact"
      onClick={collapseSidebar}
      aria-label="Collapse sidebar"
      aria-expanded={true}
      aria-controls="app-sidebar"
      title="Collapse sidebar"
      ref={collapseButtonRef}
    >
      <Icon name="panel-left" size={17} />
    </button>
    <button
      type="button"
      className="sidebar__close button button--ghost button--icon"
      onClick={closeSidebar}
      aria-label="Close navigation"
      ref={closeButtonRef}
    >
      <Icon name="close" size={18} />
    </button>
  </div>
</div>

<nav className="sidebar__nav" aria-label="Primary">
  {NAV_GROUPS.map((group) => {
    const open = !group.collapsible || sidebarIsCollapsed || regressionOpen
    const itemsId = `nav-group-${group.id}`
    return (
      <div className="nav-group" key={group.id}>
        {group.collapsible ? (
          <button
            type="button"
            className="nav-group__label nav-group__toggle"
            onClick={onToggleRegression}
            aria-expanded={open}
            aria-controls={itemsId}
            title={sidebarIsCollapsed ? group.label : undefined}
          >
            <span>{group.label}</span>
            <Icon
              name={open ? 'chevron-down' : 'chevron-right'}
              size={14}
            />
          </button>
        ) : (
          <div className="nav-group__label" aria-hidden="true">
            {group.label}
          </div>
        )}
        <div className="nav-group__items" id={itemsId}>
          {open &&
            group.items.map((item) => {
              const active = item.match(path)
              return (
                <button
                  type="button"
                  key={item.path}
                  className={cx('nav-item', active && 'nav-item--active')}
                  onClick={() => navigate(item.path)}
                  aria-current={active ? 'page' : undefined}
                  title={sidebarIsCollapsed ? item.label : undefined}
                >
                  <Icon name={item.icon} size={18} />
                  <span className="nav-item__label">{item.label}</span>
                  {item.path === '/errors' && errorCount > 0 && (
                    <span
                      className={cx(
                        'nav-item__count',
                        unseenErrors && 'nav-item__count--unseen',
                      )}
                      title={
                        unseenErrors
                          ? 'New errors since your last visit'
                          : `${errorCount} errors`
                      }
                    >
                      {errorCount}
                    </span>
                  )}
                </button>
              )
            })}
        </div>
      </div>
    )
  })}
</nav>

<div className="sidebar__spacer" />

<div className="sidebar__live">
  <div className="sidebar__row">
    <span className="sidebar__row-label">
      <StatusDot status={liveStatus} />
      <span className="sidebar__row-text">
        {liveStatus === 'live' ? 'Live' : liveStatus}
      </span>
    </span>
    {lastEventAt && (
      <span className="sidebar__row-time">{formatRelative(lastEventAt)}</span>
    )}
  </div>
  <p className="sidebar__hint">
    Local SSE feed. Nothing leaves this machine.
  </p>
</div>

<ConnectionFooter health={pageHealth} />

<div className="sidebar__footer">
  <div className="sidebar__footer-row">
    {pageHealth?.version ? (
      <span className="mono sidebar__version">v{pageHealth.version}</span>
    ) : null}
    <div className="sidebar__footer-actions">
      <button
        type="button"
        className="button button--ghost button--icon button--compact"
        onClick={cycleTheme}
        title={`Theme: ${theme}`}
        aria-label={`Theme: ${theme}. Switch theme`}
      >
        <Icon name={THEME_ICON[theme]} size={14} />
      </button>
      <a
        className="button button--ghost button--icon button--compact"
        href="https://github.com/marrrkkk/stacknext"
        target="_blank"
        rel="noreferrer"
        aria-label="StackNext on GitHub"
        title="Docs and source"
      >
        <Icon name="code" size={14} />
      </a>
    </div>
  </div>
</div>
      </aside>
  )
}
