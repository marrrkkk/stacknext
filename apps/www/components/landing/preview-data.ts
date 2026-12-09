import {
  ActivityIcon,
  AlertTriangleIcon,
  BranchIcon,
  CompareIcon,
  DatabaseIcon,
  FlagIcon,
  LayersIcon,
  LayoutGridIcon,
  PulseIcon,
  SlidersIcon,
  TerminalIcon,
} from '../icons'

export type ViewId =
  | 'overview'
  | 'requests'
  | 'traces'
  | 'database'
  | 'errors'
  | 'diagnostics'
  | 'snapshots'
  | 'runs'
  | 'baselines'
  | 'comparisons'
  | 'agents'
  | 'cases'
  | 'settings'
  | 'mcp'

export type IconComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>

export interface NavItem {
  id: ViewId
  label: string
  Icon: IconComponent
}

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Debug',
    items: [
      { id: 'overview', label: 'Overview', Icon: LayoutGridIcon },
      { id: 'requests', label: 'Requests', Icon: ActivityIcon },
      { id: 'traces', label: 'Traces', Icon: BranchIcon },
      { id: 'database', label: 'Database', Icon: DatabaseIcon },
      { id: 'errors', label: 'Errors', Icon: AlertTriangleIcon },
    ],
  },
  {
    group: 'Evidence',
    items: [
      { id: 'diagnostics', label: 'Diagnostics', Icon: PulseIcon },
      { id: 'snapshots', label: 'Snapshots', Icon: LayersIcon },
    ],
  },
  {
    group: 'Regression',
    items: [
      { id: 'runs', label: 'Test runs', Icon: TerminalIcon },
      { id: 'baselines', label: 'Baselines', Icon: FlagIcon },
      { id: 'comparisons', label: 'Comparisons', Icon: CompareIcon },
    ],
  },
  {
    group: 'Agents',
    items: [
      { id: 'agents', label: 'Agent activity', Icon: TerminalIcon },
      { id: 'cases', label: 'Cases', Icon: CompareIcon },
    ],
  },
  {
    group: 'Configure',
    items: [
      { id: 'settings', label: 'Settings', Icon: SlidersIcon },
      { id: 'mcp', label: 'MCP server', Icon: TerminalIcon },
    ],
  },
]

export interface ViewMeta {
  title: string
  sub?: string
  crumbs: string[]
  actions: 'refresh' | 'snapshots' | 'settings' | 'overview' | 'none'
  chip?: string
  info?: boolean
}

export const VIEW_META: Record<ViewId, ViewMeta> = {
  overview: { title: 'Overview', crumbs: ['stacknext-example', 'Overview'], actions: 'overview' },
  requests: {
    title: 'HTTP requests',
    sub: 'Server requests captured from Next.js root spans, with status, duration, errors and database queries.',
    crumbs: ['stacknext-example', 'Traces', 'HTTP requests'],
    actions: 'refresh',
  },
  traces: {
    title: 'Traces',
    sub: 'Every captured trace, including traces without a request root. Filter to HTTP requests or inspect the full span tree.',
    crumbs: ['stacknext-example', 'Traces'],
    actions: 'refresh',
  },
  database: {
    title: 'Queries',
    sub: 'Redacted SQL captured by the Drizzle or Prisma adapters. Open a row to inspect its normalized shape and executions. Repeated SQL appears here immediately; an N+1 finding starts at 5 repeats of the same shape in one trace.',
    crumbs: ['stacknext-example', 'Database', 'Queries'],
    actions: 'refresh',
  },
  errors: {
    title: 'Server errors',
    sub: 'Errors reported by Next.js onRequestError, linked to their request trace and grouped by fingerprint.',
    crumbs: ['stacknext-example', 'Errors', 'Server errors'],
    actions: 'refresh',
    info: true,
  },
  diagnostics: {
    title: 'Findings',
    sub: 'Deterministic, evidence-backed findings from the current retention window.',
    crumbs: ['stacknext-example', 'Diagnostics', 'Findings'],
    actions: 'refresh',
    info: true,
  },
  snapshots: {
    title: 'Snapshots',
    sub: 'Frozen, redacted copies of the in-memory sample. Snapshots keep traces, errors and queries after the live retention window ends.',
    crumbs: ['stacknext-example', 'Saved samples', 'Snapshots'],
    actions: 'snapshots',
    info: true,
  },
  runs: {
    title: 'Test runs',
    sub: 'Every capture is a historical record. Failed and incomplete runs stay visible here.',
    crumbs: ['stacknext-example', 'Regression · 1 of 3 · Capture', 'Test runs'],
    actions: 'refresh',
    chip: 'Capture history',
    info: true,
  },
  baselines: {
    title: 'Baselines',
    sub: 'Immutable snapshots saved from completed runs. A baseline is the reference side of a comparison.',
    crumbs: ['stacknext-example', 'Regression · 2 of 3 · Reference', 'Baselines'],
    actions: 'refresh',
    chip: 'Immutable reference',
    info: true,
  },
  comparisons: {
    title: 'Comparisons',
    sub: 'Report-only results of a baseline versus a later candidate run.',
    crumbs: ['stacknext-example', 'Regression · 3 of 3 · Compare', 'Comparisons'],
    actions: 'refresh',
    chip: 'Report only',
    info: true,
  },
  agents: {
    title: 'Agents',
    sub: 'Which local MCP agent session read which evidence. Attribution only; nothing leaves this machine.',
    crumbs: ['stacknext-example', 'Agent activity · local', 'Agents'],
    actions: 'refresh',
    info: true,
  },
  cases: {
    title: 'Cases',
    sub: 'Append-only records that link a hypothesis to the evidence that supports or refutes it.',
    crumbs: ['stacknext-example', 'Investigation · local', 'Cases'],
    actions: 'refresh',
    info: true,
  },
  settings: {
    title: 'Settings',
    sub: 'Capture boundaries, snapshot storage, connections and dashboard preferences.',
    crumbs: ['stacknext-example', 'Settings'],
    actions: 'settings',
  },
  mcp: {
    title: 'MCP server',
    sub: 'Local, read-only Model Context Protocol server over stdio for telemetry, diagnostics, regression records and snapshots.',
    crumbs: ['stacknext-example', 'MCP server'],
    actions: 'refresh',
  },
}

export interface MockRequest {
  method: string
  route: string
  status: string
  ms: string
  msValue: number
  queries: number
  spans: number
  trace: string
  started: string
}

export const REQUESTS: MockRequest[] = [
  {
    method: 'GET',
    route: '/api/n-plus-one',
    status: '200',
    ms: '1.19 s',
    msValue: 1190,
    queries: 9,
    spans: 7,
    trace: 'f6b219609323…',
    started: '11m ago',
  },
  {
    method: 'GET',
    route: '/projects/[id]',
    status: '200',
    ms: '5.57 s',
    msValue: 5570,
    queries: 2,
    spans: 10,
    trace: '3e0ed8444f53…',
    started: '11m ago',
  },
  {
    method: 'GET',
    route: '/',
    status: '200',
    ms: '921 ms',
    msValue: 921,
    queries: 2,
    spans: 10,
    trace: '731f22b62e53…',
    started: '11m ago',
  },
  {
    method: 'GET',
    route: '/',
    status: '200',
    ms: '5.28 s',
    msValue: 5280,
    queries: 2,
    spans: 10,
    trace: '0098307765e9…',
    started: '11m ago',
  },
]

export const SPANS = [
  { label: 'GET /api/n-plus-one', start: '0%', width: '100%', ms: '1.19 s', depth: 0 },
  { label: 'resolve page components', start: '0%', width: '60%', ms: '709 ms', depth: 1 },
  { label: 'load route module', start: '0%', width: '59%', ms: '708 ms', depth: 2 },
  { label: 'prepare route module', start: '4%', width: '4%', ms: '47 ms', depth: 3 },
  { label: 'load app route module', start: '22%', width: '22%', ms: '259 ms', depth: 3 },
  { label: 'executing api route (app) /api/n-plus-one', start: '44%', width: '6%', ms: '68 ms', depth: 2 },
  { label: 'start response', start: '83%', width: '2%', ms: '2 ms', depth: 1 },
] as const

export const KPIS = [
  {
    label: 'Requests',
    value: '4',
    note: '37 spans captured',
    spark: [18, 10, 8, 7, 6, 12, 9, 6, 5, 8, 14, 10, 7, 6, 9, 12, 8, 6, 5, 7, 10, 8, 6, 9],
    tone: 'neutral' as const,
    warn: false,
  },
  {
    label: 'Error rate',
    value: '0.0%',
    note: '0 of 4 requests failed',
    spark: [4, 3, 5, 3, 4, 3, 5, 4, 3, 4, 3, 5, 4, 3, 4, 3, 5, 4, 3, 4, 3, 5, 4, 3],
    tone: 'neutral' as const,
    warn: false,
  },
  {
    label: 'p95 latency',
    value: '5.6 s',
    note: 'avg 3.24 s',
    spark: [12, 8, 6, 22, 30, 18, 10, 8, 6, 9, 14, 11, 8, 6, 10, 16, 9, 7, 6, 8, 12, 9, 7, 10],
    tone: 'neutral' as const,
    warn: true,
  },
  {
    label: 'Slow requests',
    value: '4',
    note: 'of 4 requests above 250 ms',
    spark: [100, 55, 40, 35, 90, 100, 60, 30, 25, 45, 70, 50, 35, 30, 55, 80, 45, 35, 40, 60, 75, 50, 40, 85],
    tone: 'amber' as const,
    warn: true,
  },
]

export const FINDINGS_OVERVIEW = [
  {
    title: 'Slow requests: GET /',
    meta: 'warning · observed · / · 2 traces',
  },
  {
    title: 'Slow requests: GET /api/n-plus-one',
    meta: 'warning · observed · /api/n-plus-one · 1 trace',
  },
  {
    title: 'Possible N+1 queries: 8 similar sqlite queries on GET /api/n-plus-one',
    meta: 'warning · possible · /api/n-plus-one · 1 trace',
  },
  {
    title: 'Slow requests: GET /projects/[id]',
    meta: 'warning · observed · /projects/[id] · 1 trace',
  },
] as const

export const FINDINGS_DIAG = [
  {
    severity: 'warning',
    status: 'observed',
    title: 'Slow requests: GET /',
    traces: '2 traces',
    desc: '2 of 2 GET / requests exceeded the 250 ms request threshold (median 3101.8 ms).',
    route: '/',
    rule: 'slow-request · performance',
  },
  {
    severity: 'warning',
    status: 'observed',
    title: 'Slow requests: GET /api/n-plus-one',
    traces: '1 trace',
    desc: '1 of 1 GET /api/n-plus-one requests exceeded the 250 ms request threshold (median 1193.5 ms).',
    route: '/api/n-plus-one',
    rule: 'slow-request · performance',
  },
  {
    severity: 'warning',
    status: 'possible',
    title: 'Possible N+1 queries: 8 similar sqlite queries on GET /api/n-plus-one',
    traces: '1 trace',
    desc: '8 queries with the same normalized SQL shape ran across 1 trace on GET /api/n-plus-one.',
    route: '/api/n-plus-one',
    rule: 'n-plus-one-queries · database',
  },
  {
    severity: 'warning',
    status: 'observed',
    title: 'Slow requests: GET /projects/[id]',
    traces: '1 trace',
    desc: '1 of 1 GET /projects/[id] requests exceeded the 250 ms request threshold (median 5568.6 ms).',
    route: '/projects/[id]',
    rule: 'slow-request · performance',
  },
] as const

export const QUERY_TASKS =
  'select "id", "project_id", "title", "status", "priority", "created_at", "completed_at" from "tasks" where "project_id" = $1'
export const QUERY_PROJECT =
  'select "id", "name", "description", "created_at" from "projects" where "id" = $1'
export const QUERY_JOIN =
  'select "projects"."id", "projects"."name", "projects"."description" from "projects"'

export const QUERY_ROWS: { shape: string; route: string; trace: string }[] = [
  ...Array.from({ length: 8 }, () => ({
    shape: QUERY_TASKS,
    route: '/api/n-plus-one',
    trace: 'f6b219609323…',
  })),
  { shape: QUERY_PROJECT, route: '/api/n-plus-one', trace: 'f6b219609323…' },
  { shape: QUERY_TASKS, route: '/projects/[id]', trace: '3e0ed8444f53…' },
  { shape: QUERY_PROJECT, route: '/projects/[id]', trace: '3e0ed8444f53…' },
  { shape: QUERY_TASKS, route: '/', trace: '731f22b62e53…' },
  { shape: QUERY_JOIN, route: '/', trace: '731f22b62e53…' },
  { shape: QUERY_TASKS, route: '/', trace: '0098307765e9…' },
  { shape: QUERY_JOIN, route: '/', trace: '0098307765e9…' },
]

export const SNAPSHOT_ROWS = [
  { id: 'snap-5b85913…', source: 'Auto · exit', sourceTone: 'exit', captured: '2d ago', window: '2m 35s window', requests: '156', spans: '1,130', errors: '9', queries: '273', size: '1.1 MiB' },
  { id: 'snap-3374453…', source: 'Auto · error', sourceTone: 'error', captured: '2d ago', window: '2m 29s window', requests: '150', spans: '1,084', errors: '9', queries: '252', size: '1.1 MiB' },
  { id: 'snap-d2f91bb…', source: 'Auto · error', sourceTone: 'error', captured: '2d ago', window: '1m 29s window', requests: '84', spans: '610', errors: '6', queries: '129', size: '642.9 KiB' },
  { id: 'snap-7d3936d…', source: 'Auto · error', sourceTone: 'error', captured: '2d ago', window: '15.02 s window', requests: '22', spans: '170', errors: '1', queries: '25', size: '163.3 KiB' },
  { id: 'snap-d3a843d…', source: 'Auto · exit', sourceTone: 'exit', captured: '16d ago', window: '2m 25s window', requests: '156', spans: '1,130', errors: '9', queries: '273', size: '1.1 MiB' },
] as const

export const CASE_ROWS = [
  { title: 'E2E investigation', id: 'case_73257db…', evidence: '2', updated: '2d ago' },
  { title: 'E2E investigation', id: 'case_4a19a7f…', evidence: '2', updated: '16d ago' },
  { title: 'E2E investigation', id: 'case_74aaa1b…', evidence: '2', updated: '20d ago' },
  { title: 'E2E investigation', id: 'case_732056e…', evidence: '2', updated: '20d ago' },
  { title: 'E2E investigation', id: 'case_d1c4e6d…', evidence: '2', updated: '20d ago' },
] as const

export const MCP_CONFIG = `{
  "mcpServers": {
    "stacknext": {
      "command": "stacknext",
      "args": ["mcp"],
      "cwd": "/absolute/path/to/your/next-app"
    }
  }
}`

export const MCP_TOOL_GROUPS = [
  {
    label: 'Live sample',
    tools: [
      { name: 'get_investigation_brief', purpose: 'One bounded first read: state, counts, coverage, findings and next calls.' },
      { name: 'get_project_summary', purpose: 'Project health, counts, latency, recent errors and coverage.' },
      { name: 'list_requests', purpose: 'Filtered HTTP request roots with status, duration and errors.' },
      { name: 'get_request', purpose: 'One request with its trace, errors and database evidence.' },
      { name: 'list_traces', purpose: 'Browse every captured trace, including non-request traces.' },
      { name: 'get_trace', purpose: 'Full span tree, warnings, errors, queries and finding references.' },
      { name: 'list_errors', purpose: 'Server errors and deterministic fingerprint groups.' },
      { name: 'get_error', purpose: 'One redacted error, its stack and correlated trace.' },
      { name: 'list_database_queries', purpose: 'Redacted SQL, durations and trace correlation.' },
      { name: 'find_slow_requests', purpose: 'Requests above the configured slow threshold.' },
    ],
  },
  {
    label: 'Diagnostics',
    tools: [
      { name: 'stacknext_list_diagnostics', purpose: 'Deterministic findings over the current sample.' },
      { name: 'stacknext_get_diagnostic', purpose: 'One finding with bounded evidence and related traces.' },
      { name: 'list_cases', purpose: 'Read local append-only investigation cases, newest first.' },
      { name: 'get_case', purpose: 'One case with its hypothesis, evidence, notes and event timeline.' },
    ],
  },
  {
    label: 'Regression',
    tools: [
      { name: 'stacknext_list_test_runs', purpose: 'Saved Playwright capture runs with status, samples and environment.' },
      { name: 'stacknext_get_test_run', purpose: 'One run with its scenarios, samples and correlation evidence.' },
      { name: 'stacknext_list_baselines', purpose: 'Immutable baselines with source run, counts and environment.' },
      { name: 'stacknext_get_baseline', purpose: 'One baseline with scenarios and verified sample evidence.' },
      { name: 'stacknext_list_comparisons', purpose: 'Saved baseline-versus-candidate comparisons and verdicts.' },
      { name: 'stacknext_get_comparison', purpose: 'One comparison with per-scenario status and reasons.' },
    ],
  },
  {
    label: 'Snapshots',
    tools: [
      { name: 'stacknext_list_snapshots', purpose: 'Frozen samples saved under .stacknext/snapshots.' },
      { name: 'stacknext_get_snapshot', purpose: 'One snapshot summary with its captured counts and source.' },
      { name: 'stacknext_get_snapshot_trace', purpose: 'One trace inside a snapshot, read-only.' },
    ],
  },
] as const

export const RUN_ROWS = [
  { name: 'e2e regression candidate', id: 'run-6df4a265…', status: 'completed', scenarios: 3, samples: 9, verified: 9, duration: '50.33 s', created: '15h ago' },
  { name: 'e2e regression baseline', id: 'run-b6e0cb2d…', status: 'completed', scenarios: 3, samples: 9, verified: 9, duration: '1m 29s', created: '15h ago' },
  { name: 'e2e regression candidate', id: 'run-7a918b62…', status: 'completed', scenarios: 3, samples: 9, verified: 9, duration: '50.38 s', created: '16h ago' },
  { name: 'e2e regression baseline', id: 'run-71b319a5…', status: 'completed', scenarios: 3, samples: 9, verified: 9, duration: '55.86 s', created: '16h ago' },
  { name: 'e2e regression candidate', id: 'run-a88e5460…', status: 'completed', scenarios: 3, samples: 9, verified: 9, duration: '58.44 s', created: '16h ago' },
] as const

export const BASELINE_ROWS = [
  { name: 'e2e regression baseline', id: 'base-784c7cc…', sourceRun: 'run-b6e0cb2d…', scenarios: 3, samples: 9, created: '15h ago' },
  { name: 'e2e regression baseline', id: 'base-0e20876…', sourceRun: 'run-71b319a5…', scenarios: 3, samples: 9, created: '16h ago' },
  { name: 'e2e regression baseline', id: 'base-8fb89a1…', sourceRun: 'run-6cb0fe21…', scenarios: 3, samples: 9, created: '16h ago' },
  { name: 'e2e regression baseline', id: 'base-993aff2…', sourceRun: 'run-4aa90f66…', scenarios: 3, samples: 9, created: '16h ago' },
  { name: 'e2e regression baseline', id: 'base-3549a5f…', sourceRun: 'run-4d1ff7ff…', scenarios: 3, samples: 9, created: '17h ago' },
] as const

export const COMPARISON_ROWS = [
  { id: 'cmp-12e7c7ee…', detail: 'base-784c7cc… → run-6df4a265…', status: 'unchanged', severity: 'none', regressed: 0, unchanged: 3, inconclusive: 0, created: '15h ago' },
  { id: 'cmp-9320b051…', detail: 'base-0e20876… → run-7a918b62…', status: 'unchanged', severity: 'none', regressed: 0, unchanged: 3, inconclusive: 0, created: '16h ago' },
  { id: 'cmp-324521e8…', detail: 'base-8fb89a1… → run-a88e5460…', status: 'unchanged', severity: 'none', regressed: 0, unchanged: 3, inconclusive: 0, created: '16h ago' },
  { id: 'cmp-73ec63bd…', detail: 'base-993aff2… → run-59bbdf9a…', status: 'unchanged', severity: 'none', regressed: 0, unchanged: 3, inconclusive: 0, created: '16h ago' },
  { id: 'cmp-61424f9d…', detail: 'base-3549a5f… → run-59377f53…', status: 'unchanged', severity: 'none', regressed: 0, unchanged: 3, inconclusive: 0, created: '17h ago' },
] as const
