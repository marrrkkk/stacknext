import type { RefObject } from 'react'
import type { HealthResponse } from '@stacknext/core'
import { Icon } from '../components/Icon'
import { SampleStatus } from '../components/SampleStatus'
import { captureStatus } from '../captureStatus'
import { Kbd, StatusDot, shortcutLabel } from '../components/ui'
import { formatDuration, formatNumber } from '../format'

export function RouteFallback(): React.ReactElement {
  return (
    <div className="route-fallback" aria-busy="true">
      <span className="skeleton route-fallback__title" />
      <span className="skeleton route-fallback__card" />
      <span className="skeleton route-fallback__card" />
      <span className="sr-only">Loading page</span>
    </div>
  )
}

export function NotFound({ onNavigate }: { onNavigate: (path: string) => void }): React.ReactElement {
  return (
    <div className="not-found">
      <div className="not-found__code">404</div>
      <h1>This view does not exist</h1>
      <p className="muted">
        The dashboard has Overview, Requests, Traces, Database, Snapshots, Errors,
        Diagnostics, Agent activity, Test runs, Baselines, Comparisons, Settings and MCP server. Press{' '}
        <Kbd>{shortcutLabel('K')}</Kbd> to jump to any view.
      </p>
      <button
        type="button"
        className="button button--primary"
        onClick={() => onNavigate('/')}
      >
        Back to overview
      </button>
    </div>
  )
}

export function ConnectionFooter({ health }: { health: HealthResponse | null }): React.ReactElement {
  if (!health) {
    return (
      <div className="sidebar__connection">
        <div className="sidebar__row">
          <span className="sidebar__row-label">
            <StatusDot status="connecting" />
            Connecting…
          </span>
        </div>
        <div className="sidebar__row-meta">local collector</div>
      </div>
    )
  }
  const { connected, inactive, partial, affected } = captureStatus(health.connections)
  const primary = connected[0]
  const hasInactive = inactive.length > 0
  return (
    <div className="sidebar__connection">
      <div className="sidebar__row">
        <span className="sidebar__row-label">
          <StatusDot status={health.connected && !hasInactive ? 'live' : 'connecting'} />
          {hasInactive
            ? `${partial ? 'Partial request capture' : 'Request capture inactive'} · ${affected}`
            : health.connected
              ? primary?.serviceName ?? 'App connected'
              : 'Waiting for app'}
        </span>
      </div>
      <div className="sidebar__row-meta">
        {primary?.nextVersion ? `Next.js ${primary.nextVersion} · ` : ''}
        {hasInactive
          ? 'external OpenTelemetry provider on affected instances'
          : health.connected
            ? `${formatNumber(health.counts.spans)} spans · ${formatDuration(health.uptimeMs)} up`
            : 'make a request to start a trace'}
      </div>
    </div>
  )
}

interface TopBarProps {
  sidebarOpen: boolean
  onToggleSidebar: () => void
  projectName: string
  navigate: (path: string) => void
  pageHealth: HealthResponse | null
  menuButtonRef: RefObject<HTMLButtonElement | null>
  breadcrumbRef: (node: HTMLDivElement | null) => void
  commandTriggerRef: RefObject<HTMLButtonElement | null>
  onOpenCommand: () => void
}

export function TopBar({
  sidebarOpen,
  onToggleSidebar,
  projectName,
  navigate,
  pageHealth,
  menuButtonRef,
  breadcrumbRef,
  commandTriggerRef,
  onOpenCommand,
}: TopBarProps): React.ReactElement {
  return (
<header className="topbar">
  <button
    type="button"
    className="button button--ghost button--icon topbar__sidebar-toggle"
    onClick={onToggleSidebar}
    aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
    aria-expanded={sidebarOpen}
    aria-controls="app-sidebar"
    title="Toggle navigation"
    ref={menuButtonRef}
  >
    <Icon name="panel-left" size={16} />
  </button>
  <div className="topbar__breadcrumb">
    <button
      type="button"
      className="topbar__project topbar__project--link"
      onClick={() => navigate('/')}
      title={`Open ${projectName} overview`}
    >
      {projectName}
    </button>
    <Icon name="chevron-right" size={14} className="topbar__separator" />
    <div className="topbar__slot" ref={breadcrumbRef} />
  </div>
  <SampleStatus health={pageHealth} onNavigate={navigate} />
  <button
    type="button"
    className="topbar__command"
    ref={commandTriggerRef}
    onClick={onOpenCommand}
    aria-label="Search views and actions"
    title={`Search or jump to (${shortcutLabel('K')})`}
  >
    <Icon name="search" size={14} />
    <span className="topbar__command-label">Search or jump to…</span>
    <Kbd>{shortcutLabel('K')}</Kbd>
  </button>
</header>
  )
}
