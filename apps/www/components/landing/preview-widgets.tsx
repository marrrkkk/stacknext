import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  CheckIcon,
  ShieldCheckIcon,
} from '../icons'
import { FINDINGS_OVERVIEW, REQUESTS } from './preview-data'

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function CopyButton({ text, label }: { text: string; label: string }): React.ReactElement {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])
  const onCopy = async (): Promise<void> => {
    if (!(await copyText(text))) return
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1400)
  }
  return (
    <button type="button" className="sn-mock__head-btn" onClick={() => void onCopy()}>
      {copied ? (
        <CheckIcon width={13} height={13} strokeWidth={2.2} aria-hidden />
      ) : (
        <CopyIcon width={13} height={13} strokeWidth={2.2} aria-hidden />
      )}
      {copied ? 'Copied' : label}
    </button>
  )
}

export function SparkBars({ values, amber }: { values: number[]; amber?: boolean }): React.ReactElement {
  const max = Math.max(...values, 1)
  return (
    <div className="sn-mock__spark" aria-hidden="true">
      {values.map((value, index) => (
        <span
          key={index}
          className={amber ? 'is-amber' : undefined}
          style={{ height: `${Math.max(12, (value / max) * 100)}%` }}
        />
      ))}
    </div>
  )
}

export function StatCards({
  stats,
}: {
  stats: { label: string; value: string; note: string; dot?: 'green' | 'amber' }[]
}): React.ReactElement {
  return (
    <div className="sn-mock__kpis">
      {stats.map((stat) => (
        <div className="sn-mock-card sn-mock-kpi" key={stat.label}>
          <span>
            {stat.label}
            {stat.dot && <i className={`sn-mock__stat-dot is-${stat.dot}`} aria-hidden="true" />}
          </span>
          <strong>{stat.value}</strong>
          <small>{stat.note}</small>
        </div>
      ))}
    </div>
  )
}

export function FindingsCard(): React.ReactElement {
  return (
    <section className="sn-mock-card sn-mock__findings" aria-label="What to look at first">
      <div className="sn-mock__card-head">
        <div>
          <h4 className="sn-mock__card-title">What to look at first</h4>
          <p className="sn-mock__card-sub">
            Ranked by severity, evidence status, then recency — not a score
          </p>
        </div>
        <span className="sn-mock__view-all">
          View all <ChevronRightIcon width={12} height={12} strokeWidth={2.2} aria-hidden />
        </span>
      </div>
      {FINDINGS_OVERVIEW.map((finding, index) => (
        <div className="sn-mock__finding" key={finding.title}>
          <span className="sn-mock__rank">{index + 1}</span>
          <span className="sn-mock__finding-text">
            <span className="sn-mock__finding-title">{finding.title}</span>
            <span className="sn-mock__finding-meta">{finding.meta}</span>
          </span>
        </div>
      ))}
      <div className="sn-mock__card-foot">
        <span>Deterministic evidence — not confirmed root causes.</span>
        <span>{FINDINGS_OVERVIEW.length} findings</span>
      </div>
    </section>
  )
}

const LATENCY_BARS = [
  2850, 320, 180, 120, 260, 420, 175, 120, 340, 140, 90, 480, 150, 110, 240, 290, 90, 260, 130,
  175, 380, 160, 120, 460,
]

function clockLabel(offsetMinutes: number, now: number | null): string {
  if (now === null) return '--:--:--'
  const date = new Date(now - offsetMinutes * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function subscribeNever(): () => void {
  return () => undefined
}

// The labels are relative to now, so read the clock in the client snapshot
// (stable within a second) and render placeholders on the server; reading
// it during SSR would mismatch the hydrated client by a second or more.
function getLatencyLabelsSnapshot(): string {
  const now = Date.now()
  return [clockLabel(11, now), clockLabel(5.5, now), clockLabel(0, now)].join('|')
}

function getServerLatencyLabelsSnapshot(): string {
  return '--:--:-- |--:--:-- |--:--:--'
}

export function LatencyCard(): React.ReactElement {
  const labels = useSyncExternalStore(
    subscribeNever,
    getLatencyLabelsSnapshot,
    getServerLatencyLabelsSnapshot,
  ).split('|')
  const max = 3000
  return (
    <section className="sn-mock-card" aria-label="Recent request latency">
      <div className="sn-mock__card-head">
        <div>
          <h4 className="sn-mock__card-title">Recent request latency</h4>
          <p className="sn-mock__card-sub">
            Latest 24 requests · first visits include Next.js compile time
          </p>
        </div>
        <span className="sn-mock__legend">
          <span>
            <i className="is-ok" /> ok
          </span>
          <span>
            <i className="is-slow" /> slow &gt; 250 ms
          </span>
          <span>
            <i className="is-error" /> error
          </span>
        </span>
      </div>
      <div className="sn-mock__latency" aria-hidden="true">
        <span className="sn-mock__axis" style={{ top: 0 }}>
          3.0 s
        </span>
        <span className="sn-mock__axis" style={{ top: '48%' }}>
          1.5 s
        </span>
        <span className="sn-mock__axis is-bottom">0</span>
        <span
          className="sn-mock__latency-threshold"
          style={{ bottom: `${(250 / max) * 100}%` }}
        />
        {LATENCY_BARS.map((ms, index) => (
          <span
            key={index}
            className={`sn-mock__latency-bar ${ms > 250 ? 'is-slow' : 'is-ok'}`}
            style={{ height: `${Math.max(3, (ms / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="sn-mock__latency-times" aria-hidden="true">
        <span>{labels[0]}</span>
        <span>{labels[1]}</span>
        <span>{labels[2]}</span>
      </div>
    </section>
  )
}

export function SlowestCard(): React.ReactElement {
  const byRoute = new Map<string, { route: string; count: number; max: number; ms: string; started: string }>()
  for (const request of REQUESTS) {
    const existing = byRoute.get(request.route)
    if (existing) {
      existing.count += 1
      if (request.msValue > existing.max) {
        existing.max = request.msValue
        existing.ms = request.ms
      }
    } else {
      byRoute.set(request.route, {
        route: request.route,
        count: 1,
        max: request.msValue,
        ms: request.ms,
        started: request.started,
      })
    }
  }
  const rows = [...byRoute.values()].sort((a, b) => b.max - a.max)
  const slowest = rows[0]?.max ?? 1
  return (
    <section className="sn-mock-card" aria-label="Slowest requests">
      <div className="sn-mock__card-head">
        <div>
          <h4 className="sn-mock__card-title">Slowest requests</h4>
          <p className="sn-mock__card-sub">Top 5 routes · latest 24 requests</p>
        </div>
        <span className="sn-mock__view-all">
          View all <ChevronRightIcon width={12} height={12} strokeWidth={2.2} aria-hidden />
        </span>
      </div>
      {rows.map((row) => (
        <div className="sn-mock__slow-row" key={row.route}>
          <span className="sn-mock__slow-req">
            <span className="sn-mock-method">GET</span>
            <span className="sn-mock__finding-text">
              <span className="sn-mock__slow-route">{row.route}</span>
              <span className="sn-mock__finding-meta">
                ×{row.count} · {row.started}
              </span>
            </span>
          </span>
          <span className="sn-mock__slow-status">200</span>
          <span className="sn-mock__slow-right">
            <span className="sn-mock__slow-ms">{row.ms}</span>
            <span className="sn-mock__slow-track" aria-hidden="true">
              <span
                className="sn-mock__slow-fill is-slow"
                style={{ width: `${Math.max(5, (row.max / slowest) * 100)}%` }}
              />
            </span>
          </span>
        </div>
      ))}
    </section>
  )
}

const COVERAGE_SIGNALS: {
  name: string
  kind: string
  desc: string
  status: 'observed' | 'not-observed' | 'unknown'
  volume?: string
  seen?: string
}[] = [
  { name: 'Middleware', kind: 'framework', desc: 'Middleware.execute spans appear when Next.js middleware runs.', status: 'not-observed' },
  { name: 'HTTP request root spans', kind: 'framework', desc: 'Next.js BaseServer.handleRequest spans provide the request root.', status: 'observed', volume: '4', seen: '11m ago' },
  { name: 'Fetch calls', kind: 'framework', desc: 'Next.js AppRender.fetch spans and client fetch spans are captured.', status: 'not-observed' },
  { name: 'App Router page renders', kind: 'framework', desc: 'AppRender render spans show page rendering. Individual Server Components are not traced.', status: 'observed', volume: '2', seen: '11m ago' },
  { name: 'Server Actions', kind: 'custom', desc: 'withStackNextAction creates a named span for both success and failure.', status: 'not-observed' },
  { name: 'Route handlers', kind: 'framework', desc: 'AppRouteRouteHandlers.runHandler spans identify App Router route handlers.', status: 'observed', volume: '2', seen: '11m ago' },
  { name: 'Verbose Next.js spans', kind: 'runtime', desc: 'NEXT_OTEL_VERBOSE=1 exposes additional documented Next.js spans.', status: 'not-observed' },
  { name: 'Request error hook', kind: 'errors', desc: 'Next.js onRequestError reports server errors and correlates them.', status: 'observed', volume: '1', seen: '11m ago' },
  { name: 'Prisma queries', kind: 'database', desc: 'The Prisma query event adapter emits redacted SQL and operation.', status: 'unknown' },
  { name: 'Drizzle queries', kind: 'database', desc: 'The Drizzle Logger adapter emits redacted SQL. Durations are null.', status: 'observed', volume: '15', seen: '11m ago' },
  { name: 'Custom application spans', kind: 'custom', desc: 'withStackNextSpan and withStackNextSpanSync add application spans.', status: 'unknown' },
]

export function DiagnosticFindingsCard(): React.ReactElement {
  return (
    <section className="sn-mock-card sn-mock__diag-card" aria-label="Diagnostic findings">
      <div className="sn-mock__card-head">
        <div>
          <h4 className="sn-mock__card-title">Diagnostic findings</h4>
          <p className="sn-mock__card-sub">4 findings · 4 groups shown · rule set v3</p>
        </div>
        <span className="sn-mock__view-all">
          View all <ChevronRightIcon width={12} height={12} strokeWidth={2.2} aria-hidden />
        </span>
      </div>
      <div className="sn-mock__sev-bar" aria-hidden="true">
        <span className="is-amber" style={{ width: '100%' }} />
      </div>
      <p className="sn-mock__sev-legend">
        <span>
          <i className="is-amber" aria-hidden="true" />4 warning
        </span>
        <span className="sn-mock__finding-meta">of 4</span>
      </p>
      {FINDINGS_OVERVIEW.map((finding) => (
        <div className="sn-mock__diag-line" key={finding.title}>
          <span className="sn-mock__diag-ico is-warn" aria-hidden="true">
            !
          </span>
          <span className="sn-mock__finding-text">
            <span className="sn-mock__finding-title is-sm">{finding.title}</span>
            <span className="sn-mock__finding-meta">
              {finding.meta.split('·')[2]?.trim()} · 11m ago
            </span>
          </span>
          <span className="sn-mock__finding-meta">×1</span>
        </div>
      ))}
      <div className="sn-mock__card-foot">
        <span>Deterministic evidence — not confirmed root causes.</span>
        <span>Showing top 4 of 4</span>
      </div>
    </section>
  )
}

export function RecentErrorsCard(): React.ReactElement {
  return (
    <section className="sn-mock-card sn-mock__err-card" aria-label="Recent errors">
      <div className="sn-mock__card-head">
        <div>
          <h4 className="sn-mock__card-title">Recent errors</h4>
          <p className="sn-mock__card-sub">0 occurrences · grouped by fingerprint</p>
        </div>
        <span className="sn-mock__view-all">
          View all <ChevronRightIcon width={12} height={12} strokeWidth={2.2} aria-hidden />
        </span>
      </div>
      <div className="sn-mock__empty sn-mock__empty--card">
        <ShieldCheckIcon width={18} height={18} strokeWidth={2.2} className="sn-mock__empty-icon" aria-hidden />
        <p className="sn-mock__empty-title">No errors captured</p>
        <p className="sn-mock__empty-text">
          Server errors reported through Next.js onRequestError appear here.
        </p>
      </div>
      <div className="sn-mock__card-foot">
        <span>From the Next.js onRequestError hook.</span>
        <span>0 groups · 0 occurrences</span>
      </div>
    </section>
  )
}

export function CoverageCard(): React.ReactElement {
  const half = Math.ceil(COVERAGE_SIGNALS.length / 2)
  const columns = [COVERAGE_SIGNALS.slice(0, half), COVERAGE_SIGNALS.slice(half)]
  return (
    <section className="sn-mock-card sn-mock__coverage" aria-label="Instrumentation coverage">
      <div className="sn-mock__card-head">
        <div>
          <h4 className="sn-mock__card-title">Instrumentation coverage</h4>
          <p className="sn-mock__card-sub">Current retention window</p>
        </div>
      </div>
      <p className="sn-mock__coverage-meta">
        <span>Next.js <b>16.4.6</b></span>
        <span>SDK <b>0.17.0</b></span>
        <span>Spans exported <b>37</b></span>
        <span>Last export <b>just now</b></span>
        <span>Collector uptime <b>12m 7s</b></span>
      </p>
      <div className="sn-mock__cov-bar" aria-hidden="true">
        <span className="is-notobs" style={{ width: '28.6%' }} />
        <span className="is-unknown" style={{ width: '14.3%' }} />
        <span className="is-observed" style={{ width: '35.7%' }} />
        <span className="is-unsupported" style={{ width: '21.4%' }} />
      </div>
      <p className="sn-mock__cov-legend">
        <span><i className="is-notobs" aria-hidden="true" />4 not-observed</span>
        <span><i className="is-unknown" aria-hidden="true" />2 unknown</span>
        <span><i className="is-observed" aria-hidden="true" />5 observed</span>
        <span><i className="is-unsupported" aria-hidden="true" />3 unsupported</span>
        <span className="sn-mock__finding-meta">of 14</span>
      </p>
      <div className="sn-mock__cov-cols">
        {columns.map((column, columnIndex) => (
          <div className="sn-mock__cov-col" key={columnIndex}>
            <div className="sn-mock__cov-thead" aria-hidden="true">
              <span>Signal</span>
              <span>Volume</span>
              <span>Last seen</span>
            </div>
            {column.map((signal) => (
              <div className="sn-mock__cov-row" key={signal.name}>
                <span className={`sn-mock__cov-ico is-${signal.status}`} aria-hidden="true" />
                <span className="sn-mock__finding-text">
                  <span className="sn-mock__finding-title is-sm">
                    {signal.name} <span className="sn-mock__finding-meta">{signal.kind}</span>
                  </span>
                  <span className="sn-mock__finding-desc">{signal.desc}</span>
                </span>
                <span className="sn-mock__cov-vol">
                  {signal.volume ? (
                    <>
                      <span className="sn-mock__cov-volbar" aria-hidden="true">
                        <span style={{ width: `${Math.max(6, Number(signal.volume) * 4)}%` }} />
                      </span>
                      {signal.volume}
                    </>
                  ) : (
                    '—'
                  )}
                </span>
                <span className="sn-mock__finding-meta">{signal.seen ?? '—'}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="sn-mock__cov-more">› Show 3 unsupported by runtime</p>
      <div className="sn-mock__card-foot">
        <span>Evidence from the current retention window, not a score. Empty samples don't prove a feature is broken.</span>
        <span>4 requests · 37 spans · sample start 11m ago</span>
      </div>
    </section>
  )
}

export function Switch({
  checked,
  onToggle,
  label,
}: {
  checked: boolean
  onToggle: () => void
  label: string
}): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="sn-mock__switch"
      onClick={onToggle}
    />
  )
}

export function FilterSelect({ label }: { label: string }): React.ReactElement {
  return (
    <span className="sn-mock__select">
      {label} <ChevronDownIcon width={12} height={12} strokeWidth={2.2} aria-hidden />
    </span>
  )
}
