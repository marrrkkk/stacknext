import { useState } from 'react'
import {
  CheckIcon,
  MonitorIcon,
  MoonIcon,
  SearchIcon,
  ShieldCheckIcon,
  SlidersIcon,
  SunIcon,
  TerminalIcon,
} from '../icons'
import {
  CASE_ROWS,
  MCP_CONFIG,
  MCP_TOOL_GROUPS,
} from './preview-data'
import { CopyButton, StatCards } from './preview-widgets'

export function AgentsBody(): React.ReactElement {
  return (
    <>
      <StatCards
        stats={[
          { label: 'Sessions', value: '0', note: 'In the current 30-minute window' },
          { label: 'Reads', value: '0', note: 'Bounded, redacted audit' },
          { label: 'Evidence touched', value: '0', note: 'Unique ids' },
          { label: 'Dropped', value: '0', note: 'Cap or TTL evictions' },
        ]}
      />
      <div className="sn-mock__empty">
        <TerminalIcon width={20} height={20} strokeWidth={2.2} className="sn-mock__empty-icon" aria-hidden />
        <p className="sn-mock__empty-title">No MCP sessions yet</p>
        <p className="sn-mock__empty-text">
          Start <span className="sn-mock__mono">`stacknext mcp`</span> from a coding client, then
          read some evidence. Each session appears here with a timeline of what it read.
        </p>
      </div>
      <p className="sn-mock__footnote">
        Attribution is a label, not authorization. Session ids are local and random; header text
        is capped and stripped of control characters before it is shown.
      </p>
    </>
  )
}

export function CasesBody(): React.ReactElement {
  return (
    <>
      <StatCards
        stats={[
          { label: 'Cases', value: '10', note: 'In .stacknext/cases' },
          { label: 'Evidence ids', value: '20', note: 'Across this page' },
          { label: 'Verified', value: '10', note: 'A recorded status, not a root cause', dot: 'green' },
          { label: 'Dropped', value: '0', note: 'Malformed lines skipped' },
        ]}
      />
      <div className="sn-mock__table sn-mock__table--cases" role="table" aria-label="Cases">
        <div className="sn-mock__thead" role="row">
          <span>Case</span>
          <span>Status</span>
          <span>Evidence</span>
          <span className="sn-mock__cell--session">Session</span>
          <span>Updated</span>
        </div>
        {CASE_ROWS.map((row) => (
          <div className="sn-mock__trow sn-mock__trow--static" role="row" key={row.id}>
            <span className="sn-mock__cell-route">
              <span className="sn-mock__finding-title is-sm">{row.title}</span>
              <span className="sn-mock__cell-sub">{row.id}</span>
            </span>
            <span>
              <span className="sn-mock__chip">
                <i className="is-green" aria-hidden="true" /> verified
              </span>
            </span>
            <span>{row.evidence}</span>
            <span className="sn-mock__cell--session">human</span>
            <span>{row.updated}</span>
          </div>
        ))}
      </div>
    </>
  )
}

export function SettingsBody(): React.ReactElement {
  const [appearance, setAppearance] = useState<'Dark' | 'Light' | 'System'>('System')
  const order: ('Dark' | 'Light' | 'System')[] = ['Dark', 'Light', 'System']
  const nextAppearance = order[(order.indexOf(appearance) + 1) % order.length] ?? 'Dark'
  const configText = `{
  "dashboard": { "port": 4400 },
  "capture": { "maxSpans": 5000, "retentionMinutes": 15, "slowThresholdMs": 250 }
}`
  return (
    <>
      <StatCards
        stats={[
          { label: 'Collector', value: 'connected', note: 'v0.17.0 · 12m 21s', dot: 'green' },
          { label: 'Snapshots', value: 'Auto-save on', note: 'exit and error · keep 10' },
          { label: 'Retention', value: '5,000 spans', note: '15 min' },
        ]}
      />
      <div className="sn-mock__settings-layout">
        <div className="sn-mock__settings-main">
          <p className="sn-mock__section-label">Preferences</p>
          <div className="sn-mock__block">
            <div className="sn-mock__block-head">
              <div>
                <p className="sn-mock__block-title">Appearance</p>
                <p className="sn-mock__block-sub">Theme preference is stored in this browser</p>
              </div>
              <span className="sn-mock__chip">
                <i className="is-faint" aria-hidden="true" /> Stored in this browser
              </span>
            </div>
            <div className="sn-mock__seg" role="group" aria-label="Appearance">
              {(
                [
                  { value: 'Dark', Icon: MoonIcon },
                  { value: 'Light', Icon: SunIcon },
                  { value: 'System', Icon: MonitorIcon },
                ] as const
              ).map(({ value, Icon }) => (
                <button
                  key={value}
                  type="button"
                  className={`sn-mock__seg-btn${appearance === value ? ' is-active' : ''}`}
                  aria-pressed={appearance === value}
                  onClick={() => setAppearance(value)}
                >
                  <Icon width={14} height={14} strokeWidth={2.2} aria-hidden /> {value}
                  {appearance === value && <CheckIcon width={13} height={13} strokeWidth={2.2} aria-hidden />}
                </button>
              ))}
            </div>
            <p className="sn-mock__block-note">
              The dashboard follows the system theme by default and works fully offline.
            </p>
          </div>

          <div className="sn-mock__block">
            <p className="sn-mock__block-title">Navigation</p>
            <p className="sn-mock__block-sub">Make the dashboard fit the way you move through it</p>
            <div className="sn-mock__kv-card">
              <div className="sn-mock__kv-row">
                <span>
                  <span className="sn-mock__kv-label">Command menu</span>
                  <span className="sn-mock__kv-sub">Search and jump to any view, filtered list or action.</span>
                </span>
                <kbd className="sn-mock__kbd">Ctrl K</kbd>
              </div>
              <div className="sn-mock__kv-row">
                <span>
                  <span className="sn-mock__kv-label">Cycle theme</span>
                  <span className="sn-mock__kv-sub">Move between dark, light and system without opening this page.</span>
                </span>
                <button
                  type="button"
                  className="sn-mock__head-btn"
                  onClick={() => setAppearance(nextAppearance)}
                >
                  <MoonIcon width={13} height={13} strokeWidth={2.2} aria-hidden /> Next: {nextAppearance}
                </button>
              </div>
            </div>
          </div>

          <p className="sn-mock__section-label">Capture &amp; storage</p>
          <div className="sn-mock__block">
            <div className="sn-mock__block-head">
              <div>
                <p className="sn-mock__block-title">Configuration</p>
                <p className="sn-mock__block-sub">Read from stacknext.config.json</p>
              </div>
              <span className="sn-mock__block-chips">
                <span className="sn-mock__chip">
                  <i className="is-faint" aria-hidden="true" /> From stacknext.config.json
                </span>
                <CopyButton text={configText} label="Copy config" />
              </span>
            </div>
            <div className="sn-mock__kv-card">
              {[
                ['Dashboard port', '4,400'],
                ['Max spans', '5,000'],
                ['Retention', '15 min'],
                ['Slow threshold', '250 ms'],
                ['Snapshot auto-save', 'exit · first error'],
                ['Automatic snapshots kept', '10'],
                ['Snapshot size cap', '64 MiB (default)'],
                ['Capture fetch', 'enabled'],
              ].map(([label, value]) => (
                <div className="sn-mock__kv-row" key={label}>
                  <span className="sn-mock__kv-plain">{label}</span>
                  <span className="sn-mock__kv-value">{value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="sn-mock__block">
            <div className="sn-mock__block-head">
              <div>
                <p className="sn-mock__block-title">Snapshots</p>
                <p className="sn-mock__block-sub">
                  Keep evidence after the in-memory retention window ends
                </p>
              </div>
              <span className="sn-mock__chip">
                <i className="is-faint" aria-hidden="true" /> From stacknext.config.json
              </span>
            </div>
            <div className="sn-mock__kv-card">
              {[
                ['Auto-save on exit', 'enabled'],
                ['Auto-save on error', 'enabled · 60s cooldown'],
                ['Automatic keep', '10 snapshots'],
                ['Per-snapshot cap', '64 MiB (default)'],
              ].map(([label, value]) => (
                <div className="sn-mock__kv-row" key={label}>
                  <span className="sn-mock__kv-plain">{label}</span>
                  <span className="sn-mock__kv-value">{value}</span>
                </div>
              ))}
              <div className="sn-mock__kv-row">
                <span className="sn-mock__kv-plain">Includes:</span>
                <span className="sn-mock__chip-row">
                  <span className="sn-mock__chip">Traces</span>
                  <span className="sn-mock__chip">Errors</span>
                  <span className="sn-mock__chip">Queries</span>
                </span>
              </div>
              <div className="sn-mock__kv-row">
                <span className="sn-mock__kv-plain">Not included:</span>
                <span className="sn-mock__chip-row">
                  <span className="sn-mock__chip">Diagnostics</span>
                  <span className="sn-mock__chip">Coverage</span>
                  <span className="sn-mock__chip">Playwright artifacts</span>
                </span>
              </div>
            </div>
            <p className="sn-mock__block-note">
              Snapshots are frozen, redacted copies of one collector sample. Automatic snapshots
              are written on a graceful exit and on the first server error, then rotated. Manual
              and imported snapshots are never auto-deleted.
            </p>
          </div>

          <div className="sn-mock__block">
            <p className="sn-mock__block-title">Data safety</p>
            <p className="sn-mock__block-sub">What is stored, and what is not</p>
            <div className="sn-mock__kv-card">
              <p className="sn-mock__kv-label">Not stored</p>
              <ul className="sn-mock__safety-list">
                <li>Request bodies are never captured</li>
                <li>Headers, cookies and authorization values are dropped</li>
                <li>URL query strings and SQL bind parameters are removed</li>
              </ul>
              <p className="sn-mock__kv-label">Stays local</p>
              <ul className="sn-mock__safety-list">
                <li>Collector binds to 127.0.0.1 only</li>
              </ul>
              <p className="sn-mock__kv-label">Stored in memory</p>
              <ul className="sn-mock__safety-list">
                <li>Stack traces and redacted SQL are stored in memory</li>
                <li>Data is bounded to 5,000 spans and 15 min of retention.</li>
              </ul>
              <p className="sn-mock__kv-label">Stored on disk</p>
              <ul className="sn-mock__safety-list">
                <li>Runs, baselines and comparisons are redacted files under .stacknext</li>
                <li>Snapshots are redacted, frozen files under .stacknext/snapshots</li>
              </ul>
            </div>
            <p className="sn-mock__block-note">
              Exports and snapshots are JSON and contain the same redacted fields as the dashboard.
            </p>
          </div>

          <p className="sn-mock__section-label">Connections</p>
          <div className="sn-mock__block">
            <div className="sn-mock__block-head">
              <div>
                <p className="sn-mock__block-title">Collector</p>
                <p className="sn-mock__block-sub">Local-only ingestion endpoint</p>
              </div>
              <span className="sn-mock__block-chips">
                <span className="sn-mock__chip">
                  <i className="is-faint" aria-hidden="true" /> Live from collector
                </span>
                <span className="sn-mock__chip">
                  <i className="is-green" aria-hidden="true" /> connected
                </span>
              </span>
            </div>
            <div className="sn-mock__kv-card">
              {[
                ['Dashboard', 'http://127.0.0.1:4400'],
                ['Ingestion', 'http://127.0.0.1:4400/__stacknext/v1/ingest'],
                ['Version', 'v0.17.0'],
                ['Uptime', '12m 7s'],
                ['Connected apps', 'stacknext-example'],
                ['Telemetry', '37 spans · 0 errors · 15 queries'],
                ['Dropped events', '0'],
              ].map(([label, value]) => (
                <div className="sn-mock__kv-row" key={label}>
                  <span className="sn-mock__kv-plain">{label}</span>
                  <span className="sn-mock__kv-value sn-mock__mono">{value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="sn-mock__block">
            <div className="sn-mock__block-head">
              <div>
                <p className="sn-mock__block-title">Instrumentation</p>
                <p className="sn-mock__block-sub">Connections and exporter health</p>
              </div>
              <span className="sn-mock__chip">
                <i className="is-faint" aria-hidden="true" /> Live from collector
              </span>
            </div>
            <div className="sn-mock__kv-card">
              <div className="sn-mock__kv-row">
                <span className="sn-mock__finding-text">
                  <span className="sn-mock__finding-title is-sm">stacknext-example</span>
                  <span className="sn-mock__finding-meta">
                    Next.js 16.4.6 · SDK 0.17.0 · last seen 1s ago
                  </span>
                </span>
                <span className="sn-mock__mini-stats">
                  <span>
                    Exported <b>141</b>
                  </span>
                  <span>
                    Dropped <b>0</b>
                  </span>
                  <span>
                    Queued <b>0</b>
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="sn-mock__block">
            <p className="sn-mock__block-title">Adapters</p>
            <p className="sn-mock__block-sub">Database instrumentation snippets</p>
            <div className="sn-mock__code-card">
              <div className="sn-mock__code-head">
                <span>Drizzle adapter · TypeScript</span>
                <CopyButton
                  text="import { drizzle } from 'drizzle-orm/better-sqlite3'"
                  label="Copy Drizzle adapter snippet"
                />
              </div>
              <p className="sn-mock__block-note">Duration is not exposed by the Drizzle Logger API</p>
              <pre className="sn-mock__code">{`import { drizzle } from 'drizzle-orm/better-sqlite3'
import { createStackNextDrizzleLogger } from '@stacknext/drizzle'

export const db = drizzle(client, {
  logger: createStackNextDrizzleLogger({ databaseSystem: 'sqlite' }),
})`}</pre>
            </div>
          </div>

          <div className="sn-mock__block">
            <p className="sn-mock__block-title">MCP server</p>
            <p className="sn-mock__block-sub">Read-only stdio access for AI clients</p>
            <div className="sn-mock__kv-card">
              <div className="sn-mock__kv-row">
                <span className="sn-mock__finding-text">
                  <span className="sn-mock__mono">23 tools · read-only · stdio</span>
                  <span className="sn-mock__finding-meta">
                    Connection snippets, the full tool catalog and Agent Skill installation
                    commands live on the MCP page.
                  </span>
                </span>
                <span className="sn-mock__head-btn" aria-hidden="true">
                  Open MCP setup
                </span>
              </div>
            </div>
          </div>

          <p className="sn-mock__section-label">About</p>
          <div className="sn-mock__block">
            <p className="sn-mock__block-title">Limitations</p>
            <p className="sn-mock__block-sub">Honest boundaries of StackNext 0.6</p>
            <div className="sn-mock__kv-card">
              <p className="sn-mock__kv-label">Tracing</p>
              <ul className="sn-mock__safety-list">
                <li>Next.js built-in spans are limited to the operations Next.js exposes through OpenTelemetry.</li>
                <li>Server Components are not individually traced; route render spans are captured instead.</li>
                <li>
                  Server Actions are not automatically identified by name. Use{' '}
                  <span className="sn-mock__mono">withStackNextAction()</span> for successful
                  actions.
                </li>
              </ul>
              <p className="sn-mock__kv-label">Database</p>
              <ul className="sn-mock__safety-list">
                <li>Drizzle Logger does not expose query duration; durations are null for Drizzle queries.</li>
                <li>Database queries cannot be correlated when the driver runs outside the request async context.</li>
              </ul>
              <p className="sn-mock__kv-label">Runtime</p>
              <ul className="sn-mock__safety-list">
                <li>Edge Runtime and production deployments are not supported.</li>
              </ul>
              <div className="sn-mock__about-foot">
                <span className="sn-mock__chip-row">
                  <span className="sn-mock__chip">local-first</span>
                  <span className="sn-mock__chip">MIT licensed</span>
                  <span className="sn-mock__chip">no accounts</span>
                  <span className="sn-mock__chip">no cloud</span>
                </span>
                <span>StackNext v0.17.0</span>
              </div>
            </div>
          </div>
        </div>

        <aside className="sn-mock__onpage" aria-label="On this page">
          <p className="sn-mock__onpage-title">On this page</p>
          <p className="sn-mock__onpage-group">Preferences</p>
          <p className="sn-mock__onpage-link is-active">Appearance</p>
          <p className="sn-mock__onpage-link">Navigation</p>
          <p className="sn-mock__onpage-group">Capture &amp; storage</p>
          <p className="sn-mock__onpage-link">Configuration</p>
          <p className="sn-mock__onpage-link">Snapshots</p>
          <p className="sn-mock__onpage-link">Data safety</p>
          <p className="sn-mock__onpage-group">Connections</p>
          <p className="sn-mock__onpage-link">Collector</p>
          <p className="sn-mock__onpage-link">Instrumentation</p>
          <p className="sn-mock__onpage-link">Adapters</p>
          <p className="sn-mock__onpage-link">MCP server</p>
          <p className="sn-mock__onpage-group">About</p>
          <p className="sn-mock__onpage-link">Limitations</p>
          <div className="sn-mock__onpage-sources">
            <p className="sn-mock__onpage-title">Sources</p>
            <p className="sn-mock__onpage-text">
              A chip on a section shows where its values come from.
            </p>
            <span className="sn-mock__chip">
              <i className="is-faint" aria-hidden="true" /> Stored in this browser
            </span>
            <span className="sn-mock__chip">
              <i className="is-faint" aria-hidden="true" /> From stacknext.config.json
            </span>
            <span className="sn-mock__chip">
              <i className="is-faint" aria-hidden="true" /> Live from collector
            </span>
          </div>
        </aside>
      </div>
    </>
  )
}

export function McpBody(): React.ReactElement {
  return (
    <>
      <StatCards
        stats={[
          { label: 'Tools', value: '23', note: '10 live · 4 diagnostics · 6 regression · 3 snapshots' },
          { label: 'Collector', value: 'connected', note: 'Last heartbeat 3s ago', dot: 'green' },
          { label: 'Active agents', value: '0', note: '0 reads in the local audit' },
          { label: 'Telemetry', value: '37 spans', note: '0 errors · 15 queries' },
          { label: 'Uptime', value: '12m 49s', note: 'collector v0.17.0' },
        ]}
      />

      <div className="sn-mock__banner">
        <ShieldCheckIcon width={16} height={16} strokeWidth={2.2} className="sn-mock__banner-icon" aria-hidden />
        <p>
          <strong>Read-only by construction:</strong> every tool declares{' '}
          <span className="sn-mock__mono">readOnlyHint: true</span>; GET requests only, against a
          loopback collector. <strong>Safety boundaries</strong>
        </p>
      </div>

      <div className="sn-mock__mcp-layout">
        <section className="sn-mock-card sn-mock__mcp-connect" aria-label="Connect a client">
          <div className="sn-mock__card-head">
            <div>
              <h4 className="sn-mock__card-title">Connect a client</h4>
              <p className="sn-mock__card-sub">
                Add StackNext to any MCP-capable client on this machine
              </p>
            </div>
          </div>
          <div className="sn-mock__step">
            <span className="sn-mock__step-mark is-done">
              <CheckIcon width={12} height={12} strokeWidth={2.2} aria-hidden />
            </span>
            <div>
              <p className="sn-mock__step-title">
                Start the app{' '}
                <span className="sn-mock__chip">
                  <i className="is-green" aria-hidden="true" /> Done
                </span>
              </p>
              <p className="sn-mock__step-text">
                Start the app with <span className="sn-mock__mono">stacknext dev</span> so the
                collector and bearer token exist.
              </p>
            </div>
          </div>
          <div className="sn-mock__step">
            <span className="sn-mock__step-mark">2</span>
            <div>
              <p className="sn-mock__step-title">Add the server entry</p>
              <p className="sn-mock__step-text">
                Add the server entry below to your MCP client configuration. Point{' '}
                <span className="sn-mock__mono">cwd</span> at the Next.js app directory.
              </p>
              <div className="sn-mock__code-card">
                <div className="sn-mock__code-head">
                  <span>MCP client config · JSON</span>
                  <CopyButton text={MCP_CONFIG} label="Copy MCP config" />
                </div>
                <pre className="sn-mock__code">{MCP_CONFIG}</pre>
              </div>
            </div>
          </div>
          <div className="sn-mock__step">
            <span className="sn-mock__step-mark">3</span>
            <div>
              <p className="sn-mock__step-title">Ask for a summary</p>
              <p className="sn-mock__step-text">
                Restart the client and ask it to call{' '}
                <span className="sn-mock__mono">get_project_summary</span> first. The server reads
                the bearer token from <span className="sn-mock__mono">.stacknext/run.json</span>.
              </p>
            </div>
          </div>
        </section>

        <div className="sn-mock__mcp-side">
          <section className="sn-mock-card sn-mock__mcp-collector" aria-label="Collector">
            <div className="sn-mock__card-head">
              <div>
                <h4 className="sn-mock__card-title">Collector</h4>
                <p className="sn-mock__card-sub">Where the MCP server reads from</p>
              </div>
            </div>
            <span className="sn-mock__chip sn-mock__mcp-connected">
              <i className="is-green" aria-hidden="true" /> connected
            </span>
            <div className="sn-mock__kv-card sn-mock__kv-card--flat">
              {[
                ['Last heartbeat', '3s ago'],
                ['Dashboard', 'http://127.0.0.1:4400/'],
                ['Ingestion', 'http://127.0.0.1:4400/__stacknext/v1/ingest'],
                ['Connected apps', 'stacknext-example'],
              ].map(([label, value]) => (
                <div className="sn-mock__kv-row" key={label}>
                  <span className="sn-mock__kv-plain">{label}</span>
                  <span className="sn-mock__kv-value sn-mock__mono">{value}</span>
                </div>
              ))}
            </div>
            <span className="sn-mock__head-btn sn-mock__mcp-open" aria-hidden="true">
              <SlidersIcon width={13} height={13} strokeWidth={2.2} /> Open collector settings
            </span>
          </section>

          <section className="sn-mock-card sn-mock__mcp-safety" aria-label="Safety boundaries">
            <div className="sn-mock__card-head">
              <div>
                <h4 className="sn-mock__card-title">Safety boundaries</h4>
                <p className="sn-mock__card-sub">What the MCP server will never do</p>
              </div>
            </div>
            <ul className="sn-mock__safety-list">
              <li>
                No tool can mutate telemetry, write, delete, capture, compare, run SQL, edit
                source or change configuration
              </li>
              <li>Only GET requests to a loopback collector; non-loopback URLs are refused</li>
              <li>stdout is protocol-only; diagnostics go to stderr</li>
              <li>Responses are bounded, paginated and re-sanitized</li>
              <li>Snapshots are frozen evidence, never replayed into the live store</li>
              <li>Prompts and the Agent Skill cannot add capabilities</li>
            </ul>
          </section>
        </div>
      </div>

      <section className="sn-mock__block sn-mock__skill" aria-label="Agent skill">
        <p className="sn-mock__block-title">Agent skill</p>
        <p className="sn-mock__block-sub">
          Portable investigation guidance for supported clients. The bundled Agent Skill teaches
          an AI client the evidence-first StackNext workflow: start with coverage, read the sample
          window, use diagnostics as hypotheses, and keep snapshot evidence separate from live
          telemetry.
        </p>
        <div className="sn-mock__kv-card">
          {[
            { name: 'OpenCode', command: 'stacknext skill install --client opencode' },
            { name: 'Codex', command: 'stacknext skill install --client codex' },
            { name: 'Claude Code', command: 'stacknext skill install --client claude-code' },
          ].map((row) => (
            <div className="sn-mock__skill-row" key={row.name}>
              <span className="sn-mock__finding-text">
                <span className="sn-mock__finding-title is-sm">{row.name}</span>
                <span className="sn-mock__mono sn-mock__skill-cmd">{row.command}</span>
              </span>
              <CopyButton text={row.command} label={`Copy ${row.name}`} />
            </div>
          ))}
        </div>
        <p className="sn-mock__footnote">
          Client support is only claimed after a real end-to-end test. See
          docs/testing/agent-compatibility.md in the repository.
        </p>
      </section>

      <section className="sn-mock__block" aria-label="Tool catalog">
        <p className="sn-mock__block-title">Tool catalog</p>
        <p className="sn-mock__block-sub">
          All 23 tools are read-only and scoped to the running collector. Tool names are shown
          exactly as the server registers them. Live tools are unprefixed; diagnostics, regression
          and snapshot tools use the stacknext_ prefix.
        </p>
        <p className="sn-mock__block-text">
          Hand off to an agent. On any evidence detail page, copy the evidence prompt: it names
          the right tool and ids, carries the untrusted-data warning and contains no telemetry
          text. Watch what the agent reads on the Agents page.
        </p>
        <div className="sn-mock__filters">
          <span className="sn-mock__filter-search" aria-hidden="true">
            <SearchIcon width={13} height={13} strokeWidth={2.2} /> Search tools and purposes…
          </span>
          <span className="sn-mock__catalog-chips">
            <span className="sn-mock__chip is-active">All 23</span>
            <span className="sn-mock__chip">Live sample 10</span>
            <span className="sn-mock__chip">Diagnostics 4</span>
            <span className="sn-mock__chip">Regression 6</span>
            <span className="sn-mock__chip">Snapshots 3</span>
          </span>
        </div>
        <div className="sn-mock__table sn-mock__table--tools" role="table" aria-label="MCP tools">
          <div className="sn-mock__thead" role="row">
            <span>Tool</span>
            <span>Purpose</span>
          </div>
          {MCP_TOOL_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="sn-mock__tool-group" role="row">
                <span>{group.label}</span>
                <span className="sn-mock__finding-meta">{group.tools.length}</span>
              </div>
              {group.tools.map((tool) => (
                <div className="sn-mock__trow sn-mock__trow--static" role="row" key={tool.name}>
                  <span className="sn-mock__mono sn-mock__tool-name">{tool.name}</span>
                  <span className="sn-mock__tool-purpose">{tool.purpose}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
