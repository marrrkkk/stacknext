import type { ReactElement } from 'react'
import type { HealthResponse } from '@stacknext/core'
import type { ConfigResponse } from '../../api'
import { Badge, CopyButton, KeyValue } from '../../components/ui'
import { Icon } from '../../components/Icon'
import {
  CheckGroup,
  CheckList,
  SettingsDisclosure,
  SettingsSection,
} from '../../components/settings'
import {
  formatBinarySize,
  formatExactBytes,
  formatExactDuration,
  formatHumanDuration,
  formatNumber,
  plural,
} from '../../format'

export function ConfigurationSection({
  config,
  copyableConfig,
  capDefault,
  verbose,
}: {
  config: ConfigResponse
  copyableConfig: string
  capDefault: boolean
  verbose: HealthResponse['instrumentation']['nextOtelVerbose']
}): ReactElement {
  return (
<SettingsSection
          id="configuration"
          title="Configuration"
          description="Read from stacknext.config.json"
          source="From stacknext.config.json"
          action={
            <CopyButton
              value={copyableConfig}
              label="Copy config"
              small
            />
          }
        >
          <div className="settings-panel settings-panel--tight">
            <KeyValue
              entries={[
                {
                  label: 'Dashboard port',
                  value: formatNumber(config.config.dashboard.port),
                  numeric: true,
                },
                {
                  label: 'Max spans',
                  value: formatNumber(config.config.collector.maxSpans),
                  numeric: true,
                },
                {
                  label: 'Retention',
                  value: formatHumanDuration(config.config.collector.retentionMs),
                  title: formatExactDuration(config.config.collector.retentionMs),
                },
                {
                  label: 'Slow threshold',
                  value: formatHumanDuration(config.config.slowRequestMs),
                  title: formatExactDuration(config.config.slowRequestMs),
                },
                {
                  label: 'Snapshot auto-save',
                  value:
                    [
                      config.config.snapshots.autoOnExit ? 'exit' : null,
                      config.config.snapshots.autoOnError ? 'first error' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'disabled',
                },
                {
                  label: 'Automatic snapshots kept',
                  value: formatNumber(config.config.snapshots.autoKeep),
                  numeric: true,
                },
                {
                  label: 'Snapshot size cap',
                  value: `${formatBinarySize(config.config.snapshots.maxBytes)}${capDefault ? ' (default)' : ''}`,
                  title: formatExactBytes(config.config.snapshots.maxBytes),
                },
                {
                  label: 'Capture fetch',
                  value: config.config.instrumentation.captureFetch
                    ? 'enabled'
                    : 'disabled',
                },
                {
                  label: 'Capture errors',
                  value: config.config.instrumentation.captureErrors
                    ? 'enabled'
                    : 'disabled',
                },
                {
                  label: 'Next.js spans',
                  value: verbose.enabled
                    ? `verbose (${verbose.source})`
                    : verbose.source === 'unknown'
                      ? 'NEXT_OTEL_VERBOSE has an unrecognized value'
                      : `standard (${verbose.source})`,
                },
                {
                  label: 'Adapters',
                  value:
                    [
                      config.config.database.drizzle ? 'Drizzle' : null,
                      config.config.database.prisma ? 'Prisma' : null,
                    ]
                      .filter(Boolean)
                      .join(', ') || 'none enabled',
                },
              ]}
            />
          </div>
        </SettingsSection>
  )
}

export function SnapshotsSection({
  config,
  capDefault,
  onNavigate,
}: {
  config: ConfigResponse
  capDefault: boolean
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<SettingsSection
          id="snapshots"
          title="Snapshots"
          description="Keep evidence after the in-memory retention window ends"
          source="From stacknext.config.json"
        >
          <div className="settings-panel">
            <div className="snapshot-state">
              <div className="snapshot-state__row">
                <span>Auto-save on exit</span>
                <strong>
                  {config.config.snapshots.autoOnExit ? 'enabled' : 'disabled'}
                </strong>
              </div>
              <div className="snapshot-state__row">
                <span>Auto-save on error</span>
                <strong>
                  {config.config.snapshots.autoOnError
                    ? 'enabled · 60s cooldown'
                    : 'disabled'}
                </strong>
              </div>
              <div className="snapshot-state__row">
                <span>Automatic keep</span>
                <strong>
                  {plural(config.config.snapshots.autoKeep, 'snapshot')}
                </strong>
              </div>
              <div className="snapshot-state__row">
                <span>Per-snapshot cap</span>
                <strong
                  title={formatExactBytes(config.config.snapshots.maxBytes)}
                >
                  {formatBinarySize(config.config.snapshots.maxBytes)}
                  {capDefault ? ' (default)' : ''}
                </strong>
              </div>
            </div>
            <div className="snapshot-scope">
              <div className="snapshot-scope__row">
                <span className="snapshot-scope__label">Includes:</span>
                <span className="chip-row">
                  <Badge tone="muted">Traces</Badge>
                  <Badge tone="muted">Errors</Badge>
                  <Badge tone="muted">Queries</Badge>
                </span>
              </div>
              <div className="snapshot-scope__row">
                <span className="snapshot-scope__label">Not included:</span>
                <span className="chip-row">
                  <Badge tone="muted">Diagnostics</Badge>
                  <Badge tone="muted">Coverage</Badge>
                  <Badge tone="muted">Playwright artifacts</Badge>
                </span>
              </div>
            </div>
            <div className="settings-actions">
              <button
                type="button"
                className="button button--primary"
                onClick={() => onNavigate('/snapshots')}
              >
                <Icon name="layers" size={15} /> Open snapshots
              </button>
            </div>
            <SettingsDisclosure
              title="How snapshots work"
              storageKey="settings-snapshots-how"
            >
              <p className="settings-note">
                Snapshots are frozen, redacted copies of one collector sample.
                Automatic snapshots are written on a graceful exit and on the first
                server error, then rotated. Manual and imported snapshots are never
                auto-deleted.
              </p>
            </SettingsDisclosure>
          </div>
        </SettingsSection>
  )
}

export function DataSafetySection({
  limits,
}: {
  limits: HealthResponse['store']['limits']
}): ReactElement {
  return (
<SettingsSection
          id="data-safety"
          title="Data safety"
          description="What is stored, and what is not"
        >
          <div className="settings-panel settings-panel--tight">
            <CheckGroup title="Not stored" tone="good">
              <CheckList
                items={[
                  { tone: 'good', text: 'Request bodies are never captured' },
                  {
                    tone: 'good',
                    text: 'Headers, cookies and authorization values are dropped',
                  },
                  {
                    tone: 'good',
                    text: 'URL query strings and SQL bind parameters are removed',
                  },
                ]}
              />
            </CheckGroup>
            <CheckGroup title="Stays local" tone="good">
              <CheckList
                items={[
                  { tone: 'good', text: 'Collector binds to 127.0.0.1 only' },
                ]}
              />
            </CheckGroup>
            <CheckGroup title="Stored in memory" tone="warn">
              <CheckList
                items={[
                  {
                    tone: 'warn',
                    text: 'Stack traces and redacted SQL are stored in memory',
                  },
                  {
                    tone: 'warn',
                    text: (
                      <>
                        Data is bounded to{' '}
                        {plural(limits.maxSpans, 'span')} and{' '}
                        <span
                          title={formatExactDuration(
                            limits.retentionMs,
                          )}
                        >
                          {formatHumanDuration(limits.retentionMs)}
                        </span>{' '}
                        of retention.
                      </>
                    ),
                  },
                ]}
              />
            </CheckGroup>
            <CheckGroup title="Stored on disk" tone="warn">
              <CheckList
                items={[
                  {
                    tone: 'warn',
                    text: 'Runs, baselines and comparisons are redacted files under .stacknext',
                  },
                  {
                    tone: 'warn',
                    text: 'Snapshots are redacted, frozen files under .stacknext/snapshots',
                  },
                ]}
              />
            </CheckGroup>
            <p className="settings-note settings-note--footer">
              Exports and snapshots are JSON and contain the same redacted fields as
              the dashboard.
            </p>
          </div>
        </SettingsSection>
  )
}
