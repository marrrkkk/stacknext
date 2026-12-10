export const LINKS = {
  dashboard: 'http://127.0.0.1:4400',
  github: 'https://github.com/marrrkkk/stacknext',
  docs: 'https://docs.stacknext.space',
  quickstart: 'https://docs.stacknext.space/getting-started/quickstart',
  installation: 'https://docs.stacknext.space/installation',
  cli: 'https://docs.stacknext.space/cli/commands',
  diagnostics: 'https://docs.stacknext.space/guides/diagnostics',
  regression: 'https://docs.stacknext.space/regression-testing',
  privacy: '/privacy',
  privacyDocs: 'https://docs.stacknext.space/privacy',
  mcp: 'https://docs.stacknext.space/mcp',
  snapshots: 'https://docs.stacknext.space/guides/snapshots',
  limitations: '/limitations',
  limitationsSource: 'https://docs.stacknext.space/limitations',
  npm: 'https://www.npmjs.com/package/@stacknext/cli',
  license: '/license',
  licenseFile: 'https://github.com/marrrkkk/stacknext/blob/main/LICENSE',
  security: 'https://github.com/marrrkkk/stacknext/blob/main/SECURITY.md',
  contributing:
    'https://github.com/marrrkkk/stacknext/blob/main/CONTRIBUTING.md',
  changelog: '/changelog',
  changelogSource:
    'https://github.com/marrrkkk/stacknext/blob/main/CHANGELOG.md',
} as const

export const NAV = [
  { label: 'Product', href: '/#dashboard' },
  { label: 'Docs', href: LINKS.docs },
  { label: 'GitHub', href: LINKS.github },
] as const

export const COMPATIBILITY = [
  { label: 'Next.js 15 / 16', note: 'App Router' },
  { label: 'OpenTelemetry', note: 'Documented spans' },
  { label: 'Drizzle', note: 'Query logger' },
  { label: 'Prisma', note: 'Query events' },
  { label: 'Playwright', note: 'Scenario capture' },
  { label: 'MCP', note: 'Read-only' },
] as const

export const SPECS = [
  { label: 'Runtime', value: 'Next.js 15/16 · Node.js 20.9+' },
  { label: 'Collector', value: '127.0.0.1:4400' },
  { label: 'Store', value: '5,000 spans · 10 minutes' },
  { label: 'Diagnostics', value: '6 deterministic rules' },
  { label: 'Snapshots', value: '64 MiB each · autoKeep 10' },
  { label: 'Records', value: '16 MiB per file' },
  { label: 'MCP', value: '23 read-only tools · 5 prompts' },
  { label: 'Agent audit', value: '500 local reads · 30 minutes' },
  { label: 'Cases', value: 'Append-only · redacted' },
] as const

export const ACCESS_PATHS = [
  {
    number: '01',
    title: 'Dashboard',
    description:
      'Everything in the sample: requests, traces, queries, errors, diagnostics, snapshots and saved runs, plus the agent sessions that read them and the cases that record conclusions.',
    command: 'stacknext dev',
    href: '#tour',
    linkLabel: 'See the dashboard',
    icon: 'dashboard' as const,
  },
  {
    number: '02',
    title: 'CLI',
    description:
      'Coverage, diagnostics, exports, snapshots, captures, append-only cases and claim verification from the terminal.',
    command: 'stacknext diagnose',
    href: LINKS.cli,
    linkLabel: 'CLI reference',
    icon: 'terminal' as const,
  },
  {
    number: '03',
    title: 'MCP',
    description:
      'A read-only server for coding agents with 23 tools, 5 prompts, untrusted-data labelling, a one-call investigation brief and loopback GET requests.',
    command: 'stacknext mcp',
    href: LINKS.mcp,
    linkLabel: 'MCP reference',
    icon: 'mcp' as const,
  },
] as const

export interface TourItem {
  id: string
  label: string
  title: string
  description: string
  bullets: string[]
  image: string
  alt: string
  href: string
}

export const TOUR: TourItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    title: 'The current sample.',
    description:
      'Requests, latency, database activity, errors, coverage and open findings. The retention window stays visible.',
    bullets: [
      'The store is capped, and drop counters show when it fills.',
      'Coverage lists what the sample observed. There is no composite score.',
      'Updates live while the collector runs.',
    ],
    image: 'overview',
    alt: 'StackNext overview dashboard showing requests, latency, database activity, errors and diagnostics',
    href: LINKS.docs,
  },
  {
    id: 'traces',
    label: 'Traces',
    title: 'Follow a request through its spans.',
    description:
      'Open a route to see status, duration, server spans, database queries and any correlated errors on one timeline.',
    bullets: [
      'Built from documented Next.js telemetry only.',
      'Manual span helpers preserve return values and errors.',
      'Missing parent spans are reported as missing.',
    ],
    image: 'traces',
    alt: 'StackNext trace detail view showing a request timeline, server spans and correlated errors',
    href: LINKS.docs,
  },
  {
    id: 'database',
    label: 'Database',
    title: 'See the query without the values.',
    description:
      'Drizzle and Prisma events share the request timeline. SQL text is redacted, and bind parameters are never captured.',
    bullets: [
      'Repeated query shapes surface as N+1 signals.',
      'Drizzle query durations stay null, so they are shown as unmeasured.',
      'Slow query spans keep their documented attributes.',
    ],
    image: 'database',
    alt: 'StackNext database view showing normalized query shapes and query durations',
    href: LINKS.docs,
  },
  {
    id: 'diagnostics',
    label: 'Diagnostics',
    title: 'Findings with the evidence attached.',
    description:
      'Six rules run over the current sample: N+1 queries, slow requests, slow spans, repeated external HTTP, error fingerprints and server error responses.',
    bullets: [
      'Findings are labelled possible or observed. No finding claims a confirmed root cause.',
      'Evidence is capped and re-sanitized before it is shown.',
      'Read the evidence and limits before you change code.',
    ],
    image: 'diagnostics',
    alt: 'StackNext diagnostics view showing deterministic findings with severity and status',
    href: LINKS.diagnostics,
  },
  {
    id: 'agents',
    label: 'Agents',
    title: 'See what the agent actually read.',
    description:
      'Each local MCP session gets a random id. A bounded, redacted audit shows which records it read, so a human can follow the investigation.',
    bullets: [
      'The audit records pathnames and sorted filter keys, never query values or bodies.',
      'At most 500 reads and 50 sessions, kept for 30 minutes.',
      'Audit is local and can be disabled with agents.audit: false.',
    ],
    image: 'agents',
    alt: 'StackNext Agents page showing a local MCP session and its bounded read timeline',
    href: LINKS.mcp,
  },
  {
    id: 'cases',
    label: 'Cases',
    title: 'Pin a hypothesis to its evidence.',
    description:
      'Investigation cases are append-only local records. They link a claim to evidence ids and a deterministic verification result. MCP has no write tool and the dashboard exposes no write endpoint.',
    bullets: [
      'Written with stacknext case; read by MCP and the dashboard.',
      'Verification reports supported, contradicted or unverifiable.',
      'Unverifiable results keep that label.',
    ],
    image: 'cases',
    alt: 'StackNext case detail page showing evidence, links and a verification result',
    href: LINKS.cli,
  },
  {
    id: 'regression',
    label: 'Regression',
    title: 'Check a flow against a baseline.',
    description:
      'Playwright scenarios are tied to the server trace that ran them, then compared with a saved baseline using medians and explicit thresholds.',
    bullets: [
      'Correlation needs the injected trace id and a matching parent span.',
      'Ambiguous samples make the comparison inconclusive.',
      'Report-only unless you pass --fail-on.',
    ],
    image: 'regression',
    alt: 'StackNext regression comparison view showing a Playwright scenario compared with a saved baseline',
    href: LINKS.regression,
  },
]

export const FAQS = [
  {
    question: 'Is StackNext free?',
    answer: 'Yes. MIT licensed, with no account or paid plan.',
  },
  {
    question: 'Does any data leave my machine?',
    answer:
      'No. The collector listens on loopback and has no cloud, analytics or telemetry endpoint. An agent over MCP follows its own policy.',
  },
  {
    question: 'Which Next.js versions are supported?',
    answer:
      'Next.js 15 and 16 App Router on the Node.js runtime. Edge runtime and Pages Router are not supported.',
  },
  {
    question: 'Is this a production APM?',
    answer:
      'No. It is a local development tool with a fixed-size sample and no TLS, multi-user auth or production hardening.',
  },
  {
    question: 'Does it work with AI coding agents?',
    answer:
      'Yes. A read-only MCP server gives agents such as Claude Code, Codex and OpenCode 23 tools and five prompts. Captured text is untrusted; findings use deterministic rules.',
  },
  {
    question: 'Can I use it in CI?',
    answer: 'Yes, for capture and compare. Report-only unless you pass --fail-on.',
  },
] as const

export const PACKAGE_MANAGERS = ['pnpm', 'npm', 'bun', 'yarn'] as const

export type PackageManager = (typeof PACKAGE_MANAGERS)[number]

export const INSTALL_COMMANDS: Record<PackageManager, string> = {
  npm: 'npm install @stacknext/next && npm install --save-dev @stacknext/cli',
  pnpm: 'pnpm add @stacknext/next && pnpm add -D @stacknext/cli',
  yarn: 'yarn add @stacknext/next && yarn add -D @stacknext/cli',
  bun: 'bun add @stacknext/next && bun add -d @stacknext/cli',
}

export const FOOTER_GROUPS = [
  {
    label: 'Product',
    links: [
      { label: 'Overview', href: '/#dashboard' },
      { label: 'Diagnostics', href: LINKS.diagnostics },
      { label: 'Regression', href: LINKS.regression },
      { label: 'Snapshots', href: LINKS.snapshots },
    ],
  },
  {
    label: 'Docs',
    links: [
      { label: 'Quickstart', href: LINKS.quickstart },
      { label: 'CLI', href: LINKS.cli },
      { label: 'Privacy', href: LINKS.privacy },
      { label: 'Limitations', href: LINKS.limitations },
    ],
  },
  {
    label: 'Project',
    links: [
      { label: 'GitHub', href: LINKS.github },
      { label: 'npm', href: LINKS.npm },
      { label: 'Changelog', href: LINKS.changelog },
      { label: 'License', href: LINKS.license },
    ],
  },
] as const
