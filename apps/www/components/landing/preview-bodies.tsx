import { useState } from 'react'
import {
  ChevronRightIcon,
  ChevronDownIcon,
  CompareIcon,
  DatabaseIcon,
  InfoIcon,
  SearchIcon,
  ShieldCheckIcon,
} from '../icons'
import {
  BASELINE_ROWS,
  COMPARISON_ROWS,
  FINDINGS_DIAG,
  QUERY_ROWS,
  REQUESTS,
  RUN_ROWS,
  SNAPSHOT_ROWS,
  VIEW_META,
  type ViewId,
} from './preview-data'
import { CopyButton, FilterSelect, StatCards, Switch } from './preview-widgets'

const FETCH_TRACE = {
  method: '—',
  route: 'fetch GET https://registry.npmjs.org/-/package/next/dist-tags',
  status: '—',
  ms: '1.40 s',
  msValue: 1400,
  queries: 0,
  spans: 1,
  trace: '313bc8cc8fdc…',
  started: '11m ago',
}

export function TraceTable({
  kind,
  selected,
  onSelect,
}: {
  kind: 'requests' | 'traces'
  selected: number
  onSelect: (index: number) => void
}): React.ReactElement {
  const [httpOnly, setHttpOnly] = useState(true)
  const [slowOnly, setSlowOnly] = useState(false)
  const allRows =
    kind === 'traces'
      ? [...REQUESTS.slice(0, 3), FETCH_TRACE, ...REQUESTS.slice(3)]
      : REQUESTS
  const visible = allRows.map((request, index) => ({ request, index })).filter(
    ({ request }) => !slowOnly || request.msValue > 250,
  )
  const noun = kind === 'requests' ? 'requests' : 'traces'
  const totalSpans = visible.reduce((sum, { request }) => sum + request.spans, 0)
  const slowCount = visible.filter(({ request }) => request.msValue > 250).length
  return (
    <>
      <div className="sn-mock__filters">
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} />{' '}
          {kind === 'traces'
            ? 'Search trace, route, service or status…'
            : 'Search route, method or trace id…'}
        </span>
        <span className="sn-mock__filter-toggle">
          <Switch checked={httpOnly} onToggle={() => setHttpOnly((v) => !v)} label="HTTP requests only" />
          HTTP requests only
        </span>
        <FilterSelect label="All methods" />
        <FilterSelect label="All statuses" />
        <span className="sn-mock__filter-label">Sort:</span>
        <FilterSelect label="Newest first" />
        <span className="sn-mock__filter-toggle">
          <Switch checked={slowOnly} onToggle={() => setSlowOnly((v) => !v)} label="Slow only, over 250 milliseconds" />
          Slow only (&gt; 250 ms)
        </span>
        <span className="sn-mock__filter-count">
          {visible.length} {noun}
        </span>
      </div>

      <div className="sn-mock__table sn-mock__table--traces" role="table" aria-label={VIEW_META[kind].title}>
        <div className="sn-mock__thead" role="row">
          <span>Root operation</span>
          <span>Status</span>
          <span className="sn-mock__cell--service">Service</span>
          <span>Duration</span>
          <span>Errors</span>
          <span className="sn-mock__cell--db">DB queries</span>
          <span className="sn-mock__cell--spans">Spans</span>
          <span className="sn-mock__cell--started">Started</span>
        </div>
        {visible.map(({ request, index }) => (
          <button
            type="button"
            role="row"
            className={`sn-mock__trow${selected === index ? ' is-selected' : ''}`}
            key={`${request.route}-${request.trace}`}
            aria-pressed={selected === index}
            onClick={() => onSelect(index)}
          >
            <span className="sn-mock__cell-route">
              <span className="sn-mock__cell-route-main">
                <span className="sn-mock-method">{request.method}</span>
                <span className="sn-mock__finding-title is-sm">{request.route}</span>
              </span>
              <span className="sn-mock__cell-sub">{request.trace}</span>
            </span>
            <span>{request.status}</span>
            <span className="sn-mock__cell--service">{request.route === '/' ? 'stacknext-example' : 'stacknext-example'}</span>
            <span className="sn-mock__duration">
              {request.msValue > 250 && request.status !== '—' && (
                <i className="sn-mock__dot-slow" aria-hidden="true" />
              )}
              {request.ms}
            </span>
            <span>—</span>
            <span className="sn-mock__cell--db">{request.queries}</span>
            <span className="sn-mock__cell--spans">{request.spans}</span>
            <span className="sn-mock__cell--started">{request.started}</span>
          </button>
        ))}
        <div className="sn-mock__card-foot">
          <span>
            Showing {visible.length} {noun} · newest first
          </span>
          <span>
            0 errors · {totalSpans} spans
            {kind === 'requests' ? ` · ${slowCount} slow` : ''}
          </span>
        </div>
      </div>
    </>
  )
}

export function DatabaseBody(): React.ReactElement {
  return (
    <>
      <div className="sn-mock__filters">
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} /> Search SQL…
        </span>
        <FilterSelect label="All systems" />
        <FilterSelect label="Any duration" />
        <span className="sn-mock__filter-count">15 queries</span>
      </div>
      <div className="sn-mock__table sn-mock__table--database" role="table" aria-label="Queries">
        <div className="sn-mock__thead" role="row">
          <span>SQL</span>
          <span>System</span>
          <span>Operation</span>
          <span>Duration</span>
          <span className="sn-mock__cell--trace">Trace</span>
          <span className="sn-mock__cell--started">When</span>
          <span aria-hidden="true" />
        </div>
        {QUERY_ROWS.map((row, index) => (
          <div className="sn-mock__trow sn-mock__trow--static" role="row" key={index}>
            <span className="sn-mock__cell-route">
              <span className="sn-mock__cell-sql">{row.shape}</span>
              <span className="sn-mock__cell-sub">{row.route}</span>
            </span>
            <span>sqlite</span>
            <span>select</span>
            <span className="sn-mock__unmeasured">unmeasured</span>
            <span className="sn-mock__cell--trace">{row.trace}</span>
            <span className="sn-mock__cell--started">11m ago</span>
            <ChevronRightIcon width={14} height={14} strokeWidth={2.2} className="sn-mock__cell-chevron" aria-hidden />
          </div>
        ))}
        <div className="sn-mock__card-foot">
          <span>Showing 15 queries</span>
          <span>0 failed · 15 unmeasured</span>
        </div>
      </div>
    </>
  )
}

export function ErrorsBody({ onNavigate }: { onNavigate: (view: ViewId) => void }): React.ReactElement {
  return (
    <>
      <StatCards
        stats={[
          { label: 'Error groups', value: '0', note: 'Distinct error fingerprints' },
          { label: 'Occurrences', value: '0', note: 'Across all error groups' },
          { label: 'Affected routes', value: '0', note: 'Routes represented' },
          { label: 'Last seen', value: 'None', note: 'Most recent occurrence' },
        ]}
      />
      <div className="sn-mock__filters">
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} /> Search message or route…
        </span>
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} /> Filter by route…
        </span>
        <span className="sn-mock__filter-count">Showing 0 of 0</span>
      </div>
      <div className="sn-mock__empty">
        <ShieldCheckIcon width={20} height={20} strokeWidth={2.2} className="sn-mock__empty-icon" aria-hidden />
        <p className="sn-mock__empty-title">No server errors in the current retention window</p>
        <p className="sn-mock__empty-text">
          Error records appear when a route throws an error passed to onRequestError. A 5xx
          response without a throw appears as a failed request instead. Make a failing request,
          or use Diagnostics to review other evidence. Empty is not proof that the app is healthy.
        </p>
        <button
          type="button"
          className="sn-mock__head-btn sn-mock__empty-btn"
          onClick={() => onNavigate('requests')}
        >
          Browse requests
        </button>
      </div>
    </>
  )
}

const SAMPLE_NOTES = [
  '1 trace had spans but no captured request root; request-level rules ignored them.',
  '1 span could not be attributed to a request root and were excluded from request-level rules.',
  'One or more database queries have no measured duration; null is not treated as zero.',
] as const

function SampleNotes(): React.ReactElement {
  const [open, setOpen] = useState(false)
  return (
    <div className="sn-mock__collapsible-wrap">
      <button
        type="button"
        className="sn-mock__collapsible"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <InfoIcon width={14} height={14} strokeWidth={2.2} aria-hidden />
        <span className="sn-mock__collapsible-title">Sample notes</span>
        <span className="sn-mock__finding-meta">3 notes</span>
        <ChevronDownIcon
          width={14}
          height={14}
          strokeWidth={2.2}
          className={`sn-mock__collapsible-chevron${open ? ' is-open' : ''}`}
          aria-hidden
        />
      </button>
      {open && (
        <div className="sn-mock__sample-notes">
          <ul>
            {SAMPLE_NOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          <p>
            Findings are bounded and versioned. The same report is available from the CLI with{' '}
            <span className="sn-mock__mono">stacknext diagnose --json</span>.
          </p>
        </div>
      )}
    </div>
  )
}

export function DiagnosticsBody(): React.ReactElement {
  return (
    <>
      <div className="sn-mock__note-card">
        <DatabaseIcon width={16} height={16} strokeWidth={2.2} className="sn-mock__note-icon" aria-hidden />
        <div>
          <p className="sn-mock__note-title">N+1 visibility</p>
          <p className="sn-mock__note-text">
            Repeated SQL is visible on Database as soon as it is captured. A trace becomes an{' '}
            <span className="sn-mock__mono">n-plus-one-queries</span> finding only when the same
            normalized shape repeats at least 5 times in that trace (
            <span className="sn-mock__mono">diagnostics.repeatedQueryMin</span>). Below the
            threshold, repeated SQL is evidence, not a finding.
          </p>
        </div>
      </div>

      <StatCards
        stats={[
          { label: 'Findings', value: '4', note: 'In the current retention window' },
          { label: 'Errors', value: '0', note: 'Error-severity findings', dot: 'green' },
          { label: 'Warnings', value: '4', note: 'Slow or repeated evidence', dot: 'amber' },
          { label: 'Engine', value: '0.17.0', note: 'Rule set v3' },
        ]}
      />

      <SampleNotes />

      <div className="sn-mock__filters">
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} /> Search findings, routes or fingerprint…
        </span>
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} /> Filter by route…
        </span>
        <FilterSelect label="All categories" />
        <FilterSelect label="All severities" />
        <FilterSelect label="All statuses" />
        <span className="sn-mock__filter-count">Showing 4 of 4</span>
      </div>

      <section className="sn-mock-card sn-mock__findings sn-mock__findings--page" aria-label="Findings">
        <p className="sn-mock__group-head">
          Warnings <span>4</span>
        </p>
        {FINDINGS_DIAG.map((finding) => (
          <div className="sn-mock__diag-row" key={finding.title}>
            <span className="sn-mock__chips-col">
              <span className="sn-mock__chip">
                <i className="is-amber" aria-hidden="true" /> {finding.severity}
              </span>
              <span className="sn-mock__chip">
                <i className={finding.status === 'observed' ? 'is-green' : 'is-amber'} aria-hidden="true" />
                {finding.status}
              </span>
            </span>
            <span className="sn-mock__finding-text">
              <span className="sn-mock__finding-title">
                {finding.title}
                <span className="sn-mock__trace-count">{finding.traces}</span>
              </span>
              <span className="sn-mock__finding-desc">{finding.desc}</span>
            </span>
            <span className="sn-mock__diag-meta">
              <span>{finding.route}</span>
              <span>{finding.rule}</span>
            </span>
            <span className="sn-mock__diag-ago">11m ago</span>
            <ChevronDownIcon width={14} height={14} strokeWidth={2.2} className="sn-mock__cell-chevron" aria-hidden />
          </div>
        ))}
        <div className="sn-mock__card-foot sn-mock__diag-foot">
          <span className="sn-mock__diag-report">
            Same report: <span className="sn-mock__mono">stacknext diagnose --json</span>
            <CopyButton text="stacknext diagnose --json" label="Copy command" />
          </span>
          <span className="sn-mock__diag-pager">Showing 1–4 of 4 · 1 / 1</span>
        </div>
      </section>
    </>
  )
}

const ENV_CHIP = 'Node v24.21.0 · Next.js 16.4.6 · linux/x64'

export function RunsBody(): React.ReactElement {
  return (
    <>
      <StatCards
        stats={[
          { label: 'Capture runs', value: '107', note: 'In .stacknext/runs' },
          { label: 'Scenarios · this page', value: '75', note: 'Across 25 loaded runs' },
          { label: 'Verified samples · this page', value: '225', note: 'Trace correlation confirmed', dot: 'green' },
          { label: 'Incomplete · this page', value: '0', note: 'Reported, never fabricated' },
        ]}
      />
      <div className="sn-mock__filters">
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} /> Search runs or environment…
        </span>
        <span className="sn-mock__chip">
          <i className="is-faint" aria-hidden="true" /> {ENV_CHIP}
        </span>
        <span className="sn-mock__filter-count">25 on this page</span>
      </div>
      <div className="sn-mock__table sn-mock__table--runs" role="table" aria-label="Capture runs">
        <div className="sn-mock__thead" role="row">
          <span>Capture run</span>
          <span>Status</span>
          <span>Scenarios</span>
          <span>Samples</span>
          <span>Duration</span>
          <span>Created</span>
        </div>
        {RUN_ROWS.map((row) => (
          <div className="sn-mock__trow sn-mock__trow--static" role="row" key={row.id}>
            <span className="sn-mock__cell-route">
              <span className="sn-mock__finding-title is-sm">{row.name}</span>
              <span className="sn-mock__cell-sub">{row.id}</span>
            </span>
            <span className="sn-mock__chip">
              <i className="is-green" aria-hidden="true" /> {row.status}
            </span>
            <span>{row.scenarios}</span>
            <span className="sn-mock__cell-route">
              <span>{row.samples}</span>
              <span className="sn-mock__cell-sub">{row.verified} verified</span>
            </span>
            <span>{row.duration}</span>
            <span>{row.created}</span>
          </div>
        ))}
      </div>
    </>
  )
}

export function BaselinesBody(): React.ReactElement {
  return (
    <>
      <div className="sn-mock__note-card">
        <CompareIcon width={16} height={16} strokeWidth={2.2} className="sn-mock__note-icon" aria-hidden />
        <div>
          <p className="sn-mock__note-title">Verify a fix locally</p>
          <p className="sn-mock__note-text">
            Capture a run, save it as a baseline, apply your fix, capture a second run, then run{' '}
            <span className="sn-mock__mono">stacknext check &lt;baseline&gt; &lt;candidate&gt;</span>{' '}
            for a plain before/after verdict. A sample is verified only by the injected trace id
            plus a server span parented to the injected span id — there is no time-window fallback.
            Comparisons are report-only; gate CI with{' '}
            <span className="sn-mock__mono">--fail-on</span>. Inconclusive is never a pass.
          </p>
        </div>
      </div>
      <StatCards
        stats={[
          { label: 'Reference baselines', value: '50', note: 'In .stacknext/baselines' },
          { label: 'Scenarios · this page', value: '75', note: 'Across 25 loaded baselines' },
          { label: 'Reference samples · this page', value: '225', note: 'Frozen measurements' },
          { label: 'Latest saved · this page', value: '15h ago', note: 'e2e regression baseline' },
        ]}
      />
      <div className="sn-mock__filters">
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} /> Search baselines or source run…
        </span>
        <span className="sn-mock__chip">
          <i className="is-faint" aria-hidden="true" /> {ENV_CHIP}
        </span>
        <span className="sn-mock__filter-count">25 on this page</span>
      </div>
      <div className="sn-mock__table sn-mock__table--baselines" role="table" aria-label="Reference baselines">
        <div className="sn-mock__thead" role="row">
          <span>Reference baseline</span>
          <span>Source run</span>
          <span>Scenarios</span>
          <span>Samples</span>
          <span>Created</span>
        </div>
        {BASELINE_ROWS.map((row) => (
          <div className="sn-mock__trow sn-mock__trow--static" role="row" key={row.id}>
            <span className="sn-mock__cell-route">
              <span className="sn-mock__finding-title is-sm">{row.name}</span>
              <span className="sn-mock__cell-sub">{row.id}</span>
            </span>
            <span className="sn-mock__mono">{row.sourceRun}</span>
            <span>{row.scenarios}</span>
            <span>{row.samples}</span>
            <span>{row.created}</span>
          </div>
        ))}
      </div>
    </>
  )
}

export function ComparisonsBody(): React.ReactElement {
  return (
    <>
      <StatCards
        stats={[
          { label: 'Comparison reports', value: '50', note: 'In .stacknext/comparisons' },
          { label: 'Regressed · this page', value: '0', note: 'Across 25 loaded comparisons', dot: 'green' },
          { label: 'Improved · this page', value: '0', note: 'Measured improvement only' },
          { label: 'Inconclusive · this page', value: '0', note: 'Missing or mismatched evidence' },
        ]}
      />
      <div className="sn-mock__filters">
        <span className="sn-mock__filter-search" aria-hidden="true">
          <SearchIcon width={13} height={13} strokeWidth={2.2} /> Search comparison or baseline…
        </span>
        <span className="sn-mock__chip">
          <i className="is-green" aria-hidden="true" /> Environments compatible
        </span>
        <span className="sn-mock__filter-count">25 on this page</span>
      </div>
      <div className="sn-mock__table sn-mock__table--comparisons" role="table" aria-label="Comparison reports">
        <div className="sn-mock__thead" role="row">
          <span>Comparison report</span>
          <span>Status</span>
          <span>Severity</span>
          <span>Regressed</span>
          <span>Unchanged</span>
          <span>Inconclusive</span>
          <span>Environment</span>
          <span>Created</span>
        </div>
        {COMPARISON_ROWS.map((row) => (
          <div className="sn-mock__trow sn-mock__trow--static" role="row" key={row.id}>
            <span className="sn-mock__cell-route">
              <span className="sn-mock__mono">{row.id}</span>
              <span className="sn-mock__cell-sub">{row.detail}</span>
            </span>
            <span className="sn-mock__chip">
              <i className="is-green" aria-hidden="true" /> {row.status}
            </span>
            <span className="sn-mock__chip">
              <i className="is-faint" aria-hidden="true" /> {row.severity}
            </span>
            <span>{row.regressed}</span>
            <span>{row.unchanged}</span>
            <span>{row.inconclusive}</span>
            <span className="sn-mock__chip">
              <i className="is-green" aria-hidden="true" /> compatible
            </span>
            <span>{row.created}</span>
          </div>
        ))}
      </div>
    </>
  )
}

export function SnapshotsBody(): React.ReactElement {
  return (
    <>
      <StatCards
        stats={[
          { label: 'Saved snapshots', value: '14', note: 'Under .stacknext/snapshots' },
          { label: 'Automatic · this page', value: '10', note: 'Rotated by exit/error saves' },
          { label: 'Manual + imported · this page', value: '4', note: 'Never auto-deleted' },
          { label: 'Stored · this page', value: '12.3 MiB', note: 'Newest 2d ago' },
        ]}
      />
      <div className="sn-mock__table sn-mock__table--snapshots" role="table" aria-label="Snapshots">
        <div className="sn-mock__thead" role="row">
          <span>Snapshot</span>
          <span>Source</span>
          <span>Captured</span>
          <span>Requests</span>
          <span className="sn-mock__cell--spans">Spans</span>
          <span className="sn-mock__cell--errors">Errors</span>
          <span className="sn-mock__cell--queries">Queries</span>
          <span>Size</span>
        </div>
        {SNAPSHOT_ROWS.map((row) => (
          <div className="sn-mock__trow sn-mock__trow--static" role="row" key={row.id}>
            <span className="sn-mock__cell-route">
              <span className="sn-mock__finding-title is-sm">Untitled sample</span>
              <span className="sn-mock__cell-sub">{row.id}</span>
            </span>
            <span>
              <span className="sn-mock__chip">
                <i className={row.sourceTone === 'error' ? 'is-amber' : 'is-faint'} aria-hidden="true" />
                {row.source}
              </span>
            </span>
            <span className="sn-mock__cell-route">
              <span>{row.captured}</span>
              <span className="sn-mock__cell-sub">{row.window}</span>
            </span>
            <span>{row.requests}</span>
            <span className="sn-mock__cell--spans">{row.spans}</span>
            <span className="sn-mock__cell--errors">{row.errors}</span>
            <span className="sn-mock__cell--queries">{row.queries}</span>
            <span>{row.size}</span>
          </div>
        ))}
      </div>
    </>
  )
}
