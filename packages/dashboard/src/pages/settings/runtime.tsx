import type { ReactElement } from 'react'
import type { ConnectionInfo, HealthResponse } from '@stacknext/core'
import {
  Badge,
  Banner,
  EmptyState,
  KeyValue,
} from '../../components/ui'
import { Icon } from '../../components/Icon'
import {
  CodeBlock,
  CopyText,
  RelativeTime,
  SettingsSection,
} from '../../components/settings'
import {
  formatExactDuration,
  formatHumanDuration,
  formatNumber,
  plural,
} from '../../format'
import { MCP_TOOLS } from '../../mcp'
import { DRIZZLE_SNIPPET, PRISMA_SNIPPET, renderLimitation } from './settings-data'

export function CollectorSection({
  health,
  connected,
  droppedEvents,
}: {
  health: HealthResponse
  connected: ConnectionInfo[]
  droppedEvents: number
}): ReactElement {
  return (
<SettingsSection
          id="collector"
          title="Collector"
          description="Local-only ingestion endpoint"
          source="Live from collector"
          action={
            <Badge tone={health.connected ? 'good' : 'warn'}>
              {health.connected ? 'connected' : 'waiting'}
            </Badge>
          }
        >
          <div className="settings-panel settings-panel--tight">
            <KeyValue
              entries={[
                {
                  label: 'Dashboard',
                  value: <CopyText value={health.dashboardUrl} />,
                },
                {
                  label: 'Ingestion',
                  value: (
                    <CopyText
                      value={`${health.dashboardUrl}/__stacknext/v1/ingest`}
                    />
                  ),
                },
                { label: 'Version', value: `v${health.version}`, mono: true },
                {
                  label: 'Uptime',
                  value: formatHumanDuration(health.uptimeMs),
                  title: formatExactDuration(health.uptimeMs),
                  numeric: true,
                },
                {
                  label: 'Connected apps',
                  value:
                    connected.length > 0
                      ? connected.map((entry) => entry.serviceName).join(', ')
                      : 'none yet',
                },
                {
                  label: 'Telemetry',
                  value: `${plural(health.counts.spans, 'span')} · ${plural(health.counts.errors, 'error')} · ${plural(health.counts.databaseQueries, 'query')}`,
                  numeric: true,
                },
                {
                  label: 'Dropped events',
                  value: plural(droppedEvents, 'event'),
                  numeric: true,
                },
              ]}
            />
          </div>
        </SettingsSection>
  )
}

export function InstrumentationSection({
  connected,
  lastError,
}: {
  connected: ConnectionInfo[]
  lastError: string | null | undefined
}): ReactElement {
  return (
<SettingsSection
          id="instrumentation"
          title="Instrumentation"
          description="Connections and exporter health"
          source="Live from collector"
        >
          {connected.length === 0 ? (
            <div className="settings-panel">
              <EmptyState
                compact
                icon="server"
                title="No app heartbeat"
                description="Start Next.js with the StackNext instrumentation registered."
              />
            </div>
          ) : (
            <div className="settings-group">
              {connected.map((connection) => {
                const diagnostics = connection.diagnostics
                const dropped = diagnostics?.droppedSpans ?? 0
                const queued = diagnostics?.queueDepth ?? 0
                const warnings = [
                  dropped > 0 ? `${formatNumber(dropped)} dropped` : null,
                  queued > 0 ? `${formatNumber(queued)} queued` : null,
                ].filter((value): value is string => value !== null)
                return (
                  <div className="instrumentation-row" key={connection.instanceId}>
                    <div className="instrumentation-row__identity">
                      <div className="settings-row__label">
                        {connection.serviceName}
                        {warnings.length > 0 && (
                          <Badge tone="warn">{warnings.join(' · ')}</Badge>
                        )}
                      </div>
                      <div className="settings-row__description">
                        {connection.nextVersion
                          ? `Next.js ${connection.nextVersion} · `
                          : ''}
                        SDK {connection.sdkVersion} · last seen{' '}
                        <RelativeTime timestamp={connection.lastSeen} />
                      </div>
                    </div>
                    <dl className="instrumentation-figures">
                      <div>
                        <dt>Exported</dt>
                        <dd>
                          {formatNumber(diagnostics?.exportedSpans ?? 0)}
                        </dd>
                      </div>
                      <div>
                        <dt>Dropped</dt>
                        <dd>{formatNumber(dropped)}</dd>
                      </div>
                      <div>
                        <dt>Queued</dt>
                        <dd>{formatNumber(queued)}</dd>
                      </div>
                    </dl>
                  </div>
                )
              })}
            </div>
          )}
          {lastError && (
            <Banner tone="warn" icon="errors">
              {lastError}
            </Banner>
          )}
        </SettingsSection>
  )
}

export function AdaptersSection({
  adapter,
  onAdapterChange,
  adaptersInUse,
}: {
  adapter: 'drizzle' | 'prisma'
  onAdapterChange: (value: 'drizzle' | 'prisma') => void
  adaptersInUse: Set<'drizzle' | 'prisma'>
}): ReactElement {
  return (
<SettingsSection
          id="adapters"
          title="Adapters"
          description="Database instrumentation snippets"
        >
          <div className="settings-panel">
            <div
              className="segmented"
              role="group"
              aria-label="Choose a database adapter snippet"
            >
              {(['drizzle', 'prisma'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={
                    adapter === value
                      ? 'segmented__button is-active'
                      : 'segmented__button'
                  }
                  aria-pressed={adapter === value}
                  onClick={() => onAdapterChange(value)}
                >
                  {value === 'drizzle' ? 'Drizzle' : 'Prisma'}
                  {adaptersInUse.has(value) && (
                    <Badge tone="good" className="segmented__badge">
                      In use
                    </Badge>
                  )}
                </button>
              ))}
            </div>
            <p className="settings-note">
              {adapter === 'drizzle'
                ? 'Duration is not exposed by the Drizzle Logger API'
                : 'Subscribes to Prisma query events with real durations'}
            </p>
            <CodeBlock
              label={
                adapter === 'drizzle'
                  ? 'Drizzle adapter · TypeScript'
                  : 'Prisma adapter · TypeScript'
              }
              code={adapter === 'drizzle' ? DRIZZLE_SNIPPET : PRISMA_SNIPPET}
              copyLabel={`Copy ${adapter === 'drizzle' ? 'Drizzle' : 'Prisma'} adapter snippet`}
            />
          </div>
        </SettingsSection>
  )
}

export function McpSection({ onNavigate }: { onNavigate: (path: string) => void }): ReactElement {
  return (
<SettingsSection
          id="mcp-server"
          title="MCP server"
          description="Read-only stdio access for AI clients"
        >
          <div className="settings-panel settings-panel--split">
            <div>
              <p className="mcp-summary">
                <span className="mono">{MCP_TOOLS.length} tools</span>
                <span aria-hidden="true">·</span>
                <span>read-only</span>
                <span aria-hidden="true">·</span>
                <span className="mono">stdio</span>
              </p>
              <p className="settings-note">
                Connection snippets, the full tool catalog and Agent Skill
                installation commands live on the MCP page.
              </p>
            </div>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => onNavigate('/mcp')}
            >
              <Icon name="terminal" size={15} /> Open MCP setup
            </button>
          </div>
        </SettingsSection>
  )
}

export function LimitationsSection({
  tracingLimitations,
  databaseLimitations,
  runtimeLimitations,
  otherLimitations,
  version,
}: {
  tracingLimitations: string[]
  databaseLimitations: string[]
  runtimeLimitations: string[]
  otherLimitations: string[]
  version: string
}): ReactElement {
  return (
<SettingsSection
          id="limitations"
          title="Limitations"
          description="Honest boundaries of StackNext 0.6"
        >
          <div className="settings-panel settings-panel--quiet">
            <div className="limitation-group">
              <h3>Tracing</h3>
              <ul className="limitations">
                {tracingLimitations.map((limitation) => (
                  <li key={limitation}>{renderLimitation(limitation)}</li>
                ))}
              </ul>
            </div>
            <div className="limitation-group">
              <h3>Database</h3>
              <ul className="limitations">
                {databaseLimitations.map((limitation) => (
                  <li key={limitation}>{renderLimitation(limitation)}</li>
                ))}
              </ul>
            </div>
            <div className="limitation-group">
              <h3>Runtime</h3>
              <ul className="limitations">
                {runtimeLimitations.map((limitation) => (
                  <li key={limitation}>{renderLimitation(limitation)}</li>
                ))}
              </ul>
            </div>
            {otherLimitations.length > 0 && (
              <div className="limitation-group">
                <h3>Other</h3>
                <ul className="limitations">
                  {otherLimitations.map((limitation) => (
                    <li key={limitation}>{renderLimitation(limitation)}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="about-footer">
              <div className="badge-row">
                <Badge tone="good">local-first</Badge>
                <Badge tone="accent">MIT licensed</Badge>
                <Badge tone="muted">no accounts</Badge>
                <Badge tone="muted">no cloud</Badge>
              </div>
              <span className="about-version">StackNext v{version}</span>
            </div>
          </div>
        </SettingsSection>
  )
}
