import { useState } from 'react'
import { DEFAULT_CONFIG } from '@stacknext/core'
import { api } from '../api'
import { useAsync, type Theme } from '../hooks'
import {
  ErrorState,
  Loading,
  StatCard,
  StatStrip,
} from '../components/ui'
import { Icon } from '../components/Icon'
import {
  SettingsGroup,
  SettingsPageShell,
  SettingsRailNav,
  SourceLegend,
} from '../components/settings'
import {
  SETTINGS_NAV,
  type SettingsData,
} from './settings/settings-data'
import { AppearanceSection, NavigationSection } from './settings/appearance'
import {
  ConfigurationSection,
  DataSafetySection,
  SnapshotsSection,
} from './settings/storage'
import {
  AdaptersSection,
  CollectorSection,
  InstrumentationSection,
  LimitationsSection,
  McpSection,
} from './settings/runtime'
import {
  formatExactDuration,
  formatHumanDuration,
  formatNumber,
} from '../format'

export function SettingsPage({
  refreshKey,
  theme,
  onThemeChange,
  onCycleTheme,
  onNavigate,
}: {
  refreshKey: number
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onCycleTheme: () => void
  onNavigate: (path: string) => void
}): React.ReactElement {
  const state = useAsync<SettingsData>(
    async (signal) => {
      const [config, health, runs] = await Promise.all([
        api.config(signal),
        api.health(signal),
        api.testRuns({ limit: 1 }, signal).catch(() => null),
      ])
      return { config, health, latestRun: runs?.items[0] ?? null }
    },
    'settings',
    refreshKey,
    30_000,
  )

  if (state.loading && !state.data) {
    return (
      <>
        <SettingsPageShell title="Settings" description="Loading configuration…">
          <Loading rows={6} />
        </SettingsPageShell>
      </>
    )
  }
  if (state.error && !state.data) {
    return (
      <>
        <SettingsPageShell title="Settings">
          <ErrorState message={state.error} onRetry={state.reload} />
        </SettingsPageShell>
      </>
    )
  }
  if (!state.data) return <Loading />

  return (
    <SettingsContent
      data={state.data}
      refreshing={state.loading}
      onRefresh={state.reload}
      theme={theme}
      onThemeChange={onThemeChange}
      onCycleTheme={onCycleTheme}
      onNavigate={onNavigate}
    />
  )
}

function SettingsContent({
  data,
  refreshing,
  onRefresh,
  theme,
  onThemeChange,
  onCycleTheme,
  onNavigate,
}: {
  data: SettingsData
  refreshing: boolean
  onRefresh: () => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onCycleTheme: () => void
  onNavigate: (path: string) => void
}): React.ReactElement {
  const { config, health } = data
  const connected = health.connections.filter((connection) => connection.connected)
  const verbose = health.instrumentation.nextOtelVerbose
  const adapterNames = (['drizzle', 'prisma'] as const).filter(
    (name) => config.config.database[name],
  )
  const [adapter, setAdapter] = useState<'drizzle' | 'prisma'>(() =>
    adapterNames.includes('prisma') && !adapterNames.includes('drizzle')
      ? 'prisma'
      : 'drizzle',
  )

  const snapshotState = [
    config.config.snapshots.autoOnExit ? 'exit' : null,
    config.config.snapshots.autoOnError ? 'error' : null,
  ].filter((value): value is string => value !== null)
  const snapshotHint =
    snapshotState.length > 0
      ? `${snapshotState.join(' and ')} · keep ${formatNumber(config.config.snapshots.autoKeep)}`
      : `keep ${formatNumber(config.config.snapshots.autoKeep)}`
  const capDefault =
    config.config.snapshots.maxBytes === DEFAULT_CONFIG.snapshots.maxBytes
  const droppedEvents =
    health.store.dropped.capacity +
    health.store.dropped.retention +
    health.server.droppedMalformed +
    health.server.droppedPayload +
    health.exporter.droppedSpans +
    health.exporter.droppedEvents

  const limitations = config.limitations
  const tracingLimitations = limitations.filter((entry) =>
    /Next\.js built-in spans|Server Components|Server Actions/.test(entry),
  )
  const databaseLimitations = [
    ...limitations.filter((entry) => /Drizzle Logger/.test(entry)),
    'Database queries cannot be correlated when the driver runs outside the request async context.',
  ]
  const runtimeLimitations = limitations.filter((entry) =>
    /Edge Runtime/.test(entry),
  )
  const known = new Set([
    ...tracingLimitations,
    ...databaseLimitations,
    ...runtimeLimitations,
  ])
  const otherLimitations = limitations.filter((entry) => !known.has(entry))

  const copyableConfig = JSON.stringify(config.config, null, 2)
  const adaptersInUse = new Set(adapterNames)

  return (
    <SettingsPageShell
      eyebrow={config.projectName}
      title="Settings"
      description="Capture boundaries, snapshot storage, connections and dashboard preferences."
      actions={
        <>
          <a
            className="button button--secondary"
            href="/api/export"
            download
            title="JSON with the same redacted fields as the dashboard"
          >
            <Icon name="download" size={15} /> Export
          </a>
          <button
            type="button"
            className="button button--secondary"
            onClick={onRefresh}
            disabled={refreshing}
            aria-busy={refreshing}
          >
            <Icon
              name="refresh"
              size={15}
              className={refreshing ? 'button__spin' : undefined}
            />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </>
      }
      stats={
        <StatStrip three>
          <StatCard
            label="Collector"
            value={health.connected ? 'connected' : 'waiting'}
            tone={health.connected ? 'good' : 'warn'}
            hint={
              <span title={formatExactDuration(health.uptimeMs)}>
                v{health.version} · {formatHumanDuration(health.uptimeMs)}
              </span>
            }
            href="#collector"
            ariaLabel={`Collector ${health.connected ? 'connected' : 'waiting'}; version ${health.version}; uptime ${formatHumanDuration(health.uptimeMs)}. Jump to collector details.`}
            className="stat--wrap"
          />
          <StatCard
            label="Snapshots"
            value={snapshotState.length > 0 ? 'Auto-save on' : 'Auto-save off'}
            hint={snapshotHint}
            href="#snapshots"
            ariaLabel={`Snapshots auto-save ${snapshotState.length > 0 ? `on ${snapshotState.join(' and ')}` : 'off'}; keep ${formatNumber(config.config.snapshots.autoKeep)}. Jump to snapshot settings.`}
            className="stat--wrap"
          />
          <StatCard
            label="Retention"
            value={`${formatNumber(health.store.limits.maxSpans)} spans`}
            hint={
              <span
                title={formatExactDuration(health.store.limits.retentionMs)}
              >
                {formatHumanDuration(health.store.limits.retentionMs)}
              </span>
            }
            href="#configuration"
            ariaLabel={`Retention ${formatNumber(health.store.limits.maxSpans)} spans for ${formatHumanDuration(health.store.limits.retentionMs)}. Jump to configuration.`}
            className="stat--wrap"
          />
        </StatStrip>
      }
      rail={
        <>
          <SettingsRailNav groups={SETTINGS_NAV} />
          <SourceLegend />
        </>
      }
    >
      <SettingsGroup label="Preferences">
        <div className="settings-duo">
          <AppearanceSection theme={theme} onThemeChange={onThemeChange} />

          <NavigationSection theme={theme} onCycleTheme={onCycleTheme} />
        </div>
      </SettingsGroup>

      <SettingsGroup label="Capture & storage">
        <ConfigurationSection
          config={config}
          copyableConfig={copyableConfig}
          capDefault={capDefault}
          verbose={verbose}
        />

        <SnapshotsSection
          config={config}
          capDefault={capDefault}
          onNavigate={onNavigate}
        />

        <DataSafetySection limits={health.store.limits} />
      </SettingsGroup>

      <SettingsGroup label="Connections">
        <CollectorSection
          health={health}
          connected={connected}
          droppedEvents={droppedEvents}
        />

        <InstrumentationSection
          connected={connected}
          lastError={health.exporter.lastError}
        />

        <AdaptersSection
          adapter={adapter}
          onAdapterChange={setAdapter}
          adaptersInUse={adaptersInUse}
        />

        <McpSection onNavigate={onNavigate} />
      </SettingsGroup>

      <SettingsGroup label="About">
        <LimitationsSection
          tracingLimitations={tracingLimitations}
          databaseLimitations={databaseLimitations}
          runtimeLimitations={runtimeLimitations}
          otherLimitations={otherLimitations}
          version={config.version}
        />
      </SettingsGroup>
    </SettingsPageShell>
  )
}
