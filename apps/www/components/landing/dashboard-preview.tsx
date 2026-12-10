'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  AlertTriangleIcon,
  BrandSymbol,
  ChevronDownIcon,
  ChevronRightIcon,
  CheckIcon,
  ClockIcon,
  CodeIcon,
  DownloadIcon,
  InfoIcon,
  LayersIcon,
  MonitorIcon,
  PanelLeftIcon,
  PauseIcon,
  RefreshCwIcon,
  SearchIcon,
} from '../icons'
import {
  KPIS,
  NAV,
  VIEW_META,
  type ViewId,
} from './preview-data'
import {
  CoverageCard,
  DiagnosticFindingsCard,
  FindingsCard,
  LatencyCard,
  RecentErrorsCard,
  SlowestCard,
  SparkBars,
} from './preview-widgets'
import {
  BaselinesBody,
  ComparisonsBody,
  DatabaseBody,
  DiagnosticsBody,
  ErrorsBody,
  RunsBody,
  SnapshotsBody,
  TraceTable,
} from './preview-bodies'
import {
  AgentsBody,
  CasesBody,
  McpBody,
  SettingsBody,
} from './preview-workspace-bodies'

function OverviewBody(): React.ReactElement {
  return (
    <>
      <div className="sn-mock__kpis">
        {KPIS.map((kpi) => (
          <div className="sn-mock-card sn-mock-kpi" key={kpi.label}>
            {kpi.warn && (
              <AlertTriangleIcon width={15} height={15} strokeWidth={2.2} className="sn-mock-kpi__warn" aria-hidden />
            )}
            <span>{kpi.label}</span>
            <strong>{kpi.value}</strong>
            <small>{kpi.note}</small>
            <SparkBars values={kpi.spark} amber={kpi.tone === 'amber'} />
          </div>
        ))}
      </div>
      <FindingsCard />
      <div className="sn-mock__panels">
        <LatencyCard />
        <SlowestCard />
      </div>
      <div className="sn-mock__panels">
        <DiagnosticFindingsCard />
        <RecentErrorsCard />
      </div>
      <CoverageCard />
    </>
  )
}


function ViewBody({
  view,
  selected,
  onSelect,
  onNavigate,
}: {
  view: ViewId
  selected: number
  onSelect: (index: number) => void
  onNavigate: (view: ViewId) => void
}): React.ReactElement {
  switch (view) {
    case 'overview':
      return <OverviewBody />
    case 'requests':
      return <TraceTable kind="requests" selected={selected} onSelect={onSelect} />
    case 'traces':
      return <TraceTable kind="traces" selected={selected} onSelect={onSelect} />
    case 'database':
      return <DatabaseBody />
    case 'errors':
      return <ErrorsBody onNavigate={onNavigate} />
    case 'diagnostics':
      return <DiagnosticsBody />
    case 'snapshots':
      return <SnapshotsBody />
    case 'runs':
      return <RunsBody />
    case 'baselines':
      return <BaselinesBody />
    case 'comparisons':
      return <ComparisonsBody />
    case 'agents':
      return <AgentsBody />
    case 'cases':
      return <CasesBody />
    case 'settings':
      return <SettingsBody />
    case 'mcp':
      return <McpBody />
  }
}

export function DashboardPreview(): React.ReactElement {
  const [view, setView] = useState<ViewId>('overview')
  const [selected, setSelected] = useState(0)
  const [saved, setSaved] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [regressionOpen, setRegressionOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const meta = VIEW_META[view]
  const wrapRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState<number | null>(null)

  useLayoutEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const update = () => {
      const width = wrap.clientWidth
      setScale(width >= 900 ? width / 1280 : null)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current)
    }
  }, [])

  const onRefresh = (): void => {
    setRefreshing(true)
    if (refreshTimer.current) clearTimeout(refreshTimer.current)
    refreshTimer.current = setTimeout(() => setRefreshing(false), 600)
  }

  const refreshButton = (
    <button
      type="button"
      className={`sn-mock__head-btn${refreshing ? ' is-refreshing' : ''}`}
      onClick={onRefresh}
    >
      <RefreshCwIcon width={13} height={13} strokeWidth={2.2} aria-hidden /> Refresh
    </button>
  )

  const mock = (
    <div
      className={`sn-mock${scale ? ' sn-mock--scaled' : ''}${collapsed ? ' sn-mock--collapsed' : ''}`}
      id="demo"
    >
      <aside className="sn-mock__side">
        <div className="sn-mock__side-head">
          <span className="sn-mock__brand-mark" aria-hidden="true">
            <BrandSymbol size={16} aria-hidden />
          </span>
          <span className="sn-mock__brand-text">
            <span className="sn-mock__brand-name">StackNext</span>
            <span className="sn-mock__brand-sub">stacknext-example</span>
          </span>
          <button
            type="button"
            className="sn-mock__collapse"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
          >
            <PanelLeftIcon width={15} height={15} strokeWidth={2.2} aria-hidden />
          </button>
        </div>

        <nav className="sn-mock__rail" aria-label="Dashboard preview sections">
          {NAV.map((group) => {
            const collapsible = group.group === 'Regression'
            const open = !collapsible || regressionOpen
            const label = collapsible ? (
              <button
                type="button"
                className="sn-mock__group-label sn-mock__group-toggle"
                aria-expanded={open}
                onClick={() => setRegressionOpen((value) => !value)}
              >
                <span>{group.group}</span>
                {open ? (
                  <ChevronDownIcon width={13} height={13} strokeWidth={2.2} aria-hidden />
                ) : (
                  <ChevronRightIcon width={13} height={13} strokeWidth={2.2} aria-hidden />
                )}
              </button>
            ) : (
              <p className="sn-mock__group-label">{group.group}</p>
            )
            return (
            <div key={group.group}>
              {label}
              {open && group.items.map((item) => (
                <button
                  className={`sn-mock__item${view === item.id ? ' is-active' : ''}`}
                  type="button"
                  key={item.id}
                  aria-pressed={view === item.id}
                  onClick={() => setView(item.id)}
                >
                  <item.Icon width={16} height={16} strokeWidth={2.2} aria-hidden />
                  {item.label}
                </button>
              ))}
            </div>
            )
          })}
        </nav>

        <div className="sn-mock__side-foot">
          <div>
            <p className="sn-mock__live-label">
              <span className="sn-mock__live-dot" aria-hidden="true" /> Live
            </p>
            <p className="sn-mock__live-sub">Local SSE feed. Nothing leaves this machine.</p>
          </div>
          <div>
            <p className="sn-mock__live-label">
              <span className="sn-mock__live-dot" aria-hidden="true" /> stacknext-example
            </p>
            <p className="sn-mock__live-sub">Next.js 16.4.6 · 37 spans · 12m 7s up</p>
          </div>
        </div>

        <div className="sn-mock__version">
          <span>v0.17.0</span>
          <span className="sn-mock__version-icons" aria-hidden="true">
            <MonitorIcon width={13} height={13} strokeWidth={2.2} />
            <CodeIcon width={13} height={13} strokeWidth={2.2} />
          </span>
        </div>
      </aside>

      <div className="sn-mock__col">
        <div className="sn-mock__topbar">
          <p className="sn-mock__crumb">
            {meta.crumbs.map((crumb, index) => (
              <span key={crumb} className="sn-mock__crumb-seg">
                {index > 0 && <ChevronRightIcon width={12} height={12} strokeWidth={2.2} aria-hidden />}
                <span className={index === meta.crumbs.length - 1 ? 'sn-mock__crumb-current' : undefined}>
                  {crumb}
                </span>
              </span>
            ))}
          </p>
          <div className="sn-mock__top-right">
            <span className="sn-mock__expires">
              <ClockIcon width={13} height={13} strokeWidth={2.2} aria-hidden /> Expires in 15m
            </span>
            <button
              type="button"
              className="sn-mock__save"
              aria-pressed={saved}
              onClick={() => setSaved((value) => !value)}
            >
              {saved ? (
                <CheckIcon width={13} height={13} strokeWidth={2.2} aria-hidden />
              ) : (
                <LayersIcon width={13} height={13} strokeWidth={2.2} aria-hidden />
              )}
              {saved ? 'Saved' : 'Save sample'}
            </button>
            <span className="sn-mock__search" aria-hidden="true">
              <SearchIcon width={13} height={13} strokeWidth={2.2} />
              Search or jump to…
              <kbd className="sn-mock__kbd">Ctrl K</kbd>
            </span>
          </div>
        </div>

        <div className="sn-mock__main">
          <div className="sn-mock__head">
            <div>
              <strong className="sn-mock__title">
                {meta.title}
                {meta.info && (
                  <InfoIcon
                    width={13}
                    height={13}
                    strokeWidth={2.2}
                    className="sn-mock__title-info"
                    aria-hidden
                  />
                )}
              </strong>
              {view === 'overview' ? (
                <p className="sn-mock__head-sub">
                  <span className="sn-mock__live-dot" aria-hidden="true" />
                  Live · stacknext-example · updated just now
                </p>
              ) : (
                meta.sub && <p className="sn-mock__head-sub-text">{meta.sub}</p>
              )}
            </div>
            <div className="sn-mock__head-actions">
              {meta.chip && (
                <span className="sn-mock__chip">
                  <i className="is-faint" aria-hidden="true" /> {meta.chip}
                </span>
              )}
              {meta.actions === 'overview' && (
                <>
                  <button type="button" className="sn-mock__head-btn" aria-label="Pause live updates">
                    <PauseIcon width={13} height={13} strokeWidth={2.2} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={`sn-mock__head-btn${refreshing ? ' is-refreshing' : ''}`}
                    aria-label="Refresh"
                    onClick={onRefresh}
                  >
                    <RefreshCwIcon width={13} height={13} strokeWidth={2.2} aria-hidden />
                  </button>
                </>
              )}
              {meta.actions === 'refresh' && refreshButton}
              {meta.actions === 'snapshots' && (
                <>
                  <button type="button" className="sn-mock__head-btn is-primary" onClick={() => setSaved(true)}>
                    <LayersIcon width={13} height={13} strokeWidth={2.2} aria-hidden /> Save current sample
                  </button>
                  {refreshButton}
                </>
              )}
              {meta.actions === 'settings' && (
                <>
                  <span className="sn-mock__head-btn" aria-hidden="true">
                    <DownloadIcon width={13} height={13} strokeWidth={2.2} /> Export
                  </span>
                  {refreshButton}
                </>
              )}
            </div>
          </div>
          <ViewBody view={view} selected={selected} onSelect={setSelected} onNavigate={setView} />
        </div>
      </div>
    </div>
  )

  return (
    <div className="sn-mock-scale-wrap" ref={wrapRef}>
      {scale ? (
        <div className="sn-mock-scale-outer" style={{ height: 900 * scale }}>
          <div className="sn-mock-scale-inner" style={{ transform: `scale(${scale})` }}>
            {mock}
          </div>
        </div>
      ) : (
        mock
      )}
    </div>
  )
}
