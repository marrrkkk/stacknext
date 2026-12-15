# Changelog

All notable changes to StackNext are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:eb672a1d8931953934b4596e054bd241859cae312aaa69b52d658a079281cd4b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:588fb0a0359b40691822da878ffcafe43983898e50142dd692ce14da113ec679 -->

## [Unreleased]

## [0.19.1] - 2026-12-15

### Changed

- The website header buttons (theme toggle, GitHub Star and Install) now use the same size, radius, shadow and 13px semibold Inter type as the Copy setup prompt button, with identical geometry in light and dark mode.

### Fixed

- The website no longer logs a React script-tag warning for the theme bootstrap or a hydration mismatch for the dashboard preview latency clock.

## [0.19.0] - 2026-12-10

## [0.18.0] - 2026-12-10

### Added

- Diagnostic findings now carry an additive, deterministic `action` pointer
  (route, method, representative trace, redacted query fingerprint, count and
  measured total) derived only from already-sanitized fields. The CLI `diagnose`
  command prints it as a "next look" line and the dashboard diagnostic detail
  page renders it as an actionable card; no causality is implied.
- Added a bounded, ranked "what's wrong now" brief. Findings are deduplicated
  and ordered by severity, evidence status and recency (never a score), then
  surfaced identically in the CLI brief, the dashboard overview card and the
  read-only MCP `get_investigation_brief` tool as additive data.
- Added `stacknext check <baseline> <candidate>`, a guided before/after verdict
  over two captured runs. It reuses the deterministic comparison engine, prints
  `verified`, `failed` or `inconclusive` with query and latency deltas, and is
  report-only unless `--fail-on` is set. Regression pages explain the
  capture → baseline → fix → check loop.
- Added `stacknext quickstart` guidance to `init` and `doctor`: a single
  deterministic command describes the shortest path from a detected project to
  a live sample, with only the outstanding adapter steps listed.
- Added `stacknext demo`, which serves a bounded synthetic sample in a dedicated
  loopback collector so the dashboard is populated on first run. Demo data is
  labelled, fully redacted and never written into a live project's records.
- Added `stacknext case report`, a reviewable report of the evidence an agent
  read, the conclusion it reached and whether a deterministic verification
  supported it. A conclusion is labelled `verified-claim` only when a matching
  verification was recorded; it is never presented as a confirmed root cause.
- Added opt-in redacted source hints. With `diagnostics.sourceHints: true`, a
  project-relative `file:line` may be derived from already-captured error stacks;
  absolute paths, home directories and machine identifiers fail closed. It is
  off by default and adds no new captured field.
- Added bounded trace pinning. `stacknext pin add|remove|list` pins a trace so it
  survives the retention window; the registry is capped at 50, pinned state is
  additive metadata on reads, and MCP reports the pinned count. An opt-in
  `diagnostics.autoPin` policy also pins the traces behind error, slow-request
  and N+1 findings when a report is generated, without changing captured data.
- `stacknext dev` now prints a compact "what to look at first" line from the
  shared brief and refreshes it while the collector runs. The dashboard overview
  shows a "Sample data" badge for the demo collector and a copyable demo command
  when the live store is empty; the diagnostics list and detail pages open the
  next piece of evidence through the finding's action pointer.
- Added a report-only visual snapshot diff on the snapshot detail page. Two
  frozen redacted snapshots are compared by redacted shape/count; no score is
  computed and neither snapshot is replayed into the live store.
- Added `GET /api/overview`, an authenticated combined read that returns the
  summary payload and the recent request page so the dashboard refreshes every
  overview panel with one request.
- Every MCP tool result now carries `meta.trust: "untrusted-application-data"`
  and an integer `meta.revision`, so agents can treat captured telemetry as
  evidence and re-check narrow queries when the store changes. A revision is
  comparable only within one collector process.
- `stacknext doctor` now reports an `Agents` group covering MCP server
  readiness, the installed Agent Skill, the managed `AGENTS.md` block, local
  package docs and runtime token file permissions. All checks are warnings by
  default and the token is never printed.
- Added `get_investigation_brief`, a bounded read-only MCP tool that returns
  project and connection state, counts, coverage limits, up to three findings,
  three errors and three slow requests plus deterministic suggested next calls.
  It is the recommended first call; no stacks, SQL or raw telemetry text are
  included.
- Added a bounded, local-only audit of MCP agent reads. Each `stacknext mcp`
  process uses a random session id; the collector records pathnames, sorted
  query key names, detail ids, tool names and status/duration for at most 500
  events and 50 sessions over 30 minutes. A new dashboard Agents page lists
  sessions and timelines with "Read by agent" chips on evidence pages.
  `agents.audit: false` disables it; no query values, bodies, tokens or machine
  and user identifiers are captured.
- Added a "Copy evidence prompt" action to error, trace, diagnostic, comparison
  and snapshot detail pages. The prompt contains only validated record ids and
  exact MCP tool/prompt names, the untrusted-data warning and a `stacknext case
  add` footer; it adds no new API route or network request.
- Added local, append-only investigation cases. `stacknext case
  new|add|note|close|list|show` writes redacted `events.jsonl` files with private
  permissions and explicit caps; the collector serves them read-only and MCP
  adds read-only `list_cases` and `get_case` tools. Dashboard `/cases` pages show
  the folded case, evidence links and session link. No write surface was added
  to MCP or the dashboard.
- Added `stacknext verify`, which checks a claim with deterministic bounded
  predicates (`requestStatus`, `maxDatabaseQueries`, `maxRequestDuration`,
  `diagnosticStatus`) and returns `supported`, `contradicted` or `unverifiable`
  with evidence ids, revision and sample size. Exit codes are 0, 1 and 2;
  `--case` saves a claim with any predicate or re-runs a saved claim, appends
  the result to a case, and the dashboard renders it. No LLM, source edit or MCP
  write tool is involved.

### Changed

- The landing page now follows gofunc's paper-and-ink layout: a centered hero
  without eyebrows or a mascot, straight edge rules, an interactive dashboard
  preview, a centered "Before you start" accordion and a mascot-free footer. A
  dark/light control chooses between gofunc's neutral palettes with a black or
  white primary button instead of a blue accent. The hero uses gofunc's Geist
  Inter Variable, JetBrains Mono Variable and Geist Pixel Circle fonts and font
  sizes, and the buttons keep its exact rounded shape, inset
  highlights and stacked shadows. The nav uses gofunc's static GitHub pill, a
  leftmost theme toggle and an "Install" action; the hero offers "Install" and
  "Docs". The dashboard remains reachable at 127.0.0.1:4400.
- Dashboard buttons and accent tokens use the same black/white pairing, while
  the shell, sidebar, routes and layout remain unchanged.
- Captured text is sanitized at the MCP boundary: invisible control, bidi and
  zero-width characters are removed and a single text field is capped at 64,000
  characters. Stored evidence is unchanged.
- The collector store now evicts, prunes and correlates in indexed time
  instead of rescanning retained telemetry: capacity churn past the span cap
  is several times faster, untraced-error correlation uses route-and-time
  indexes with identical winner semantics, and normalization skips provably
  no-op redaction and URL work. Outputs are unchanged; see
  `docs/architecture/invariants.md` for measurements and the property tests
  that pin the semantics.
- Diagnostics format v2 and rule-set v3: query evidence `sqlFingerprint` is now
  a bounded hash of the normalized SQL shape instead of the full shape text,
  and the display text remains the bounded `sqlPreview`. Comparisons against
  baselines captured under rule-set v2 report the rule-set mismatch as
  inconclusive rather than comparing across rule outputs.

- Dashboard trace and database lists now coalesce live refreshes every two
  seconds and use span/query-specific refresh keys; trace rows are memoized.
  Live evidence and snapshots are unchanged.
- The dashboard bundles only the Latin Inter font subset and loads the command
  palette on first use, restoring headroom under the initial JavaScript budget.
- Small landing-page labels and code snippets were enlarged for legibility, and
  the dashboard sidebar's items, icons and text were scaled up slightly without
  changing its width.
- Tightened the landing page copy to remove filler, staged openers and
  AI-sounding phrasing. Claims, commands, links and privacy details are unchanged.
- CI now enforces the dashboard performance budgets with
  `pnpm benchmark:dashboard -- --enforce`.

### Removed

- Removed 98 index-reachable exports from internal packages that had no
  in-repository references (core/regression schema and option types,
  internal helpers, and unused public-package types). This is a breaking
  change for any external importer of those names and lands with the next
  minor release under the pre-1.0 policy; see ADR 0003 for the schedule
  and the one retained exception (`DiagnosticRuleSummary`, required for
  declaration emit). Behavior, CLI, MCP tools, and wire formats are
  unchanged.

### Fixed

- Slow-request diagnostic details no longer interpolate a raw span name; the
  dominant contributor now goes through the same sanitized, bounded span-name
  path as sibling evidence, and database system/operation evidence fields are
  capped and re-sanitized in the engine.
- Aligned the website install command and `stacknext init` with the documented
  dependency split: `@stacknext/next` is a runtime dependency and
  `@stacknext/cli` a development dependency.
- Removed the untested Cursor deeplink from the website setup prompt. The copied
  prompt still works in any client, including the tested OpenCode.
- Corrected npm MCP configuration examples to set the app working directory and
  fixed the `baseline save` example in the Agent Skill.
- Updated stale version, route and layout values in the documentation.

## [0.16.0] - 2026-11-17

### Added

- Added a setup prompt control to the website hero. It copies a one-line
  instruction for coding agents, opens the prompt directly in Claude Code,
  Codex or Cursor, and links to a hosted `stacknext-setup` skill at
  `/agent-setup/SKILL.md`.
- Added `stacknext mcp --check`, an in-memory protocol check that lists the MCP
  tools and prompts, calls `get_project_summary` and exits non-zero when the
  collector or server surface is unavailable.
- Added `stacknext skill uninstall`, which previews installed Agent Skill
  directories by default and removes them with `--yes`.
- Added an external-provider signal to the SDK heartbeat. When another
  OpenTelemetry provider already owns tracing, StackNext now reports
  `provider: "external"` so `status`, `doctor` and the dashboard can explain
  why request capture is inactive instead of showing a healthy but empty
  connection.
- Added `doctor` capture verification and first-request guidance to `status`,
  the dashboard and the installation docs.
- Added a maintainer runbook, an aggregate adoption-metrics process and a
  version-parity check covering the root, app and package manifests, engine
  constants and Agent Skill metadata.

### Changed

- Rebuilt the website install command as a shared shadcn-style tabbed card in
  the hero and closing call to action, with pnpm, npm, bun and yarn tabs, a
  monochrome manager icon that follows the selected tab, a single copy control
  and a mobile command layout. The redundant `Full setup` link is gone.
- Grouped dashboard navigation into Debug, Evidence, collapsible Regression and
  Configure, with Requests as a first-class view.
- Empty database, diagnostics, errors and traces views now link to the next
  diagnostic step instead of only describing the absence of data.
- Error occurrence rows now show an explicit open affordance, and the raw stack
  disclosure is labelled as a verbatim redacted stack.
- `stacknext init` now asks Drizzle and Prisma users to verify adapter
  registration instead of repeating an add-this hint after setup is complete.
- Clarified that the first request to a route includes Next.js compile time, so
  latency comparisons should use a warmed route.
- Documented `@stacknext/next` as an application dependency and
  `@stacknext/cli` as a development dependency, with npm-native MCP commands.
- `stacknext uninstall` now reports Agent Skill directories that remain after
  package removal and points at `stacknext skill uninstall`.

### Fixed

- `stacknext dev` now refuses to start when a live Next.js dev server already
  owns the project, preventing a second server from running without StackNext
  instrumentation.
- Documented `diagnostics.repeatedQueryMin` on Diagnostics and Database, so
  repeated SQL below the N+1 threshold is not mistaken for a missing finding.

## [0.15.0] - 2026-11-12

## [0.14.0] - 2026-11-12

## [0.13.0] - 2026-11-12

### Fixed

- Return MCP check setup failures as JSON and recognize existing Next.js 15
  and 16.0.0 dev workers on Linux when no JSON lock is available.


<!-- /coderabbit-ai-generated:v1 -->
- Scoped dashboard capture warnings to affected services and instances, kept
  Regression navigation available in the collapsed sidebar, and clarified live
  request/error and saved snapshot empty states.
- Close the StackNext transport when yielding to an external OpenTelemetry
  provider without shutting down the application provider.

<!-- /coderabbit-ai-generated:v1 -->

## [0.12.1] - 2026-11-11

### Changed

- Reduced dashboard live-refresh load: SSE events are coalesced to at most one
  React update per second, refresh keys are scoped to the resource a page reads,
  hidden tabs stop live flushes and interval reads, and in-flight requests use a
  single trailing refresh instead of abort/restart churn. Runs, baselines,
  comparisons, settings and snapshot views no longer reload on telemetry ticks.
- Reduced dashboard request amplification. Overview reuses coverage and bounded
  error groups from `/api/summary` and memoizes chart derivations; database and
  error detail pages scan on longer intervals. The summary response gains
  optional `recentErrorGroups` capped at five groups, while older collectors
  still work through a fallback request.
- Split dashboard routes with `React.lazy`, isolated the React vendor chunk and
  added `content-visibility` for long trace timelines. The initial JavaScript is
  now 120.0 KiB gzip across two chunks and the largest route chunk is 7.8 KiB.

### Added

- Added `pnpm benchmark:dashboard`, a Playwright benchmark for live-refresh
  request counts, long tasks, heap/DOM counters, hidden-tab behavior and bundle
  budgets. It is report-only unless `--enforce` is passed, which enforces total
  initial JavaScript, largest initial chunk and largest route chunk sizes.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:03b09cd1bbf807a84398deba49465ab0ee1de41e10f26df24d5836b651480750 -->

### Fixed

- Release store read caches immediately when telemetry changes or is removed.
- Refresh database and error correlations when spans arrive, allow manual
  refresh to recover from stalled requests, and preserve reconnecting status
  through delayed telemetry flushes.
- Bounded the collector snapshot cache by both entry count and 32 MiB of
  estimated retained snapshot memory, with LRU eviction and uncached delivery
  for oversized snapshots.


<!-- /coderabbit-ai-generated:v1 -->

- Reused revision-keyed trace indexes across the configured and internal
  slow-request thresholds, so alternating reads at the same revision do not
  rebuild the same index.
- Capped `/api/summary` recent error groups at five groups rather than five
  error rows.
- Restored Overview's 15-second interval polling when live updates are not
  paused; the pause flag had inverted the condition.
- Release PRs now ignore HTML comment markers in `CHANGELOG.md` when generating
  the website changelog, so bot-maintained sections no longer block a release.

## [0.12.0] - 2026-11-11

### Added

- Added App Router SEO plumbing to the website: `robots.txt`, a static
  `sitemap.xml`, canonical and social metadata, and JSON-LD for the
  organization, website, free software application, landing-page FAQ and page
  breadcrumbs. Canonical and sitemap URLs stay omitted unless
  `NEXT_PUBLIC_SITE_URL` is set, so a local build never invents a domain.
- Added generated 1200×630 Open Graph and Twitter cards for the landing page
  and every content route, built with `next/og` from a shared layout.

## [0.11.1] - 2026-11-10

## [0.11.0] - 2026-11-10

## [0.10.0] - 2026-11-09

Packaged documentation, a browsable documentation site and release automation
that keeps generated docs current.

### Added

- Added canonical `docs/` directories to every package archive. The CLI ships
  command, configuration, agent-setup and skill references; core ships schemas,
  redaction, transport and snapshot docs; and the Next.js, Drizzle, Prisma,
  Playwright and regression packages ship reference and troubleshooting
  guides.
- Documented the dashboard, diagnostics and MCP packages, completing reference
  coverage for both public and internal packages.
- Added a Mintlify documentation site with overview, getting-started, guide,
  security, AI-agent, contributing and reference sections, plus local
  `pnpm docs:dev` preview.
- Added `pnpm docs:sync` and `pnpm docs:check` tooling to generate the CLI
  package index and Mintlify package pages, and to validate generated docs,
  links and navigation in CI.

### Fixed

- Release PRs now regenerate versioned package documentation before committing,
  so generated copies match the release.
- Release verification now waits up to five minutes per package for npm
  registry propagation, configurable with `STACKNEXT_REGISTRY_WAIT_MS`, to
  tolerate replicas that serve stale 404s.
- Release PRs are opened with a GitHub App token or `RELEASE_PR_TOKEN` and
  queued for auto-merge after required checks, so generated pull requests run
  normal CI.

## [0.9.0] - 2026-11-09

Opt-in agent instructions for projects that use coding agents.

### Added

- Added opt-in `stacknext init --agents`, which creates or updates only the
  managed StackNext block in `AGENTS.md`. It lists the package documentation
  that resolves from the project, preserves user content and CRLF line endings,
  is idempotent, and refuses duplicate or partial marker blocks. Default
  `stacknext init` behavior is unchanged.

## [0.8.0] - 2026-11-08

A rebuilt example app that shares the dashboard's interface language and walks
through every supported evidence path.

### Changed

- Replaced `apps/example-next-app` with `apps/example`, a Next.js 16 App Router
  task tracker built on Drizzle and better-sqlite3, with an overview, project
  list and detail pages, reset controls and the dashboard's design tokens,
  shell, cards, tables and chips.
- Added `/scenarios`, which maps each demo route to the telemetry it produces
  and can generate traffic with one click, plus `/actions-demo` for successful,
  failing, redirect, not-found and concurrent Server Actions.
- Kept the slow, error, N+1, slow-DB, repeated-fetch and custom-work routes,
  expanded the annotated Playwright suite to cover traffic generation and task
  mutations, and documented warm-up, capture and baseline commands.

## [0.7.0] - 2026-11-07

Saved snapshots, diagnostics rule set v2, a bundled Agent Skill and a
redesigned dashboard.

### Added

- Added saved snapshots: a redacted, versioned freeze of the current sample
  under `.stacknext/snapshots`. Save manually from the dashboard or
  `stacknext snapshot save`, automatically on a graceful `stacknext dev` exit
  and on the first error with a 60-second cooldown, or import an existing export.
  Snapshots browse read-only traces, errors, database queries and raw export
  without replaying into the live store. Automatic exit/error snapshots keep the
  newest 10 by default; manual and imported snapshots are never auto-deleted.
  Each snapshot is capped at 64 MiB and oversized saves fail instead of
  truncating.
- Added three read-only MCP snapshot tools: `stacknext_list_snapshots`,
  `stacknext_get_snapshot` and `stacknext_get_snapshot_trace`. Snapshot data is
  frozen evidence and carries no live diagnostics or coverage.
- Added `stacknext snapshot save|list|show|export|import|delete` and the
  collector snapshot APIs (`GET/POST /api/snapshots`, import, delete, export and
  scoped trace/error/database reads).
- Added dashboard `/snapshots` and `/snapshots/:id` pages with scoped trace,
  error and database routes, plus a topbar save dialog and sample countdown.
- Split the old Settings page into `/settings` and `/mcp`. Settings now covers
  collector, adapters, snapshots and appearance; `/mcp` documents client setup,
  the read-only tool catalog and the Agent Skill.
- Bundled the `stacknext-debugging` Agent Skill in the `@stacknext/cli`
  archive. `stacknext skill path` prints the bundled directory, and
  `stacknext skill install --client opencode|codex|claude-code` copies it into a
  project without overwriting an existing copy unless `--force` is passed.
- The release archive check now fails when the bundled skill is missing or its
  `metadata.version` does not match the package version.
- Added the `brand/` identity kit: Open Span SVG masters, lockups, wordmark,
  app-icon variants, PNG exports, web icons and usage guidelines.
- Added a command menu (`Cmd/Ctrl+K`) with grouped navigation,
  filtered request views and appearance/layout actions, plus a topbar search
  trigger.

### Changed

- Expanded deterministic diagnostics to rule set v2: grouped N+1 and repeated
  HTTP findings across traces, a route-level `slow-request` rule, self-time
  `slow-span` attribution with Next.js phases and contributors, route-aware
  single and repeated error findings, a `server-error-response` rule for 5xx
  responses without a correlated error, sample-integrity notes, and
  affected-trace/contributor/occurrence evidence in the CLI, dashboard, API and
  MCP output. Regression comparisons now treat different or unknown diagnostics
  rule-set versions as inconclusive.
- Added a `snapshots` config block with `autoOnExit`, `autoOnError`, `autoKeep`
  and `maxBytes` defaults, and documented snapshot storage, rotation and
  redaction alongside regression records.
- The Agent Skill now documents the twenty read-only MCP tools and a saved
  snapshot evidence workflow.
- Clarified the dashboard regression workflow. Test runs, Baselines and
  Comparisons now share a three-step Capture → Baseline → Compare strip, and
  each page has role-specific headers, stats, table labels and actions so
  capture history, immutable references and report-only comparisons are not
  mistaken for the same resource.
- Merged the Requests page into Traces. `/traces` is the canonical list and
  `/traces?view=requests` adds the HTTP-only view with method, status and slow
  filters; `/requests` and `/requests/:traceId` redirect to the equivalent
  traces URLs. Removed the duplicate request detail API in favour of
  `/api/traces/:traceId`; `/api/requests` remains as a compatibility projection
  and the MCP `get_request` tool remains as an alias for `get_trace`.
- Replaced the dashboard's placeholder gradient mark with the monochrome Open
  Span symbol and added the favicon SVG/ICO/PNG set, Apple touch icon and web
  manifest. The symbol inherits `currentColor`, so it follows both themes.
- Reworked the sidebar into Observe, Investigate, Test and Configure groups
  with direct links to Test runs, Baselines and Comparisons. The desktop
  sidebar collapses to a 64 px rail from its brand-row control or
  `Cmd/Ctrl+B`, persists in `localStorage`, and keeps its drawer, focus and
  inert behaviour on mobile. The collapsed rail replaces the logo with the
  expand control.
- Moved page titles, descriptions and actions into a shared content-level page
  header. The topbar now carries breadcrumbs, the command trigger and
  connection status, with the navigation trigger shown on mobile only.
- Added a Settings > Navigation section for the sidebar preference, command
  menu, sidebar shortcut and theme cycle.
- Tightened the dashboard's small-screen layouts: stat strips use a compact
  two-column grid, list tables keep only their primary columns below `640px`,
  coverage and regression evidence wrap cleanly, and Settings exposes
  Export/Refresh in the page header with Appearance and Navigation first.
- Redesigned the dashboard with a refreshed visual system without changing
  data, routes, visible copy, API behavior or local-only guarantees. The new
  shell uses a 244 px recessed sidebar, an 8 px-inset content panel and a 40 px
  header bar; screens use an Inter-based 11/12/13/15/20/24 px type scale,
  hairline borders, edge-to-edge tables and 360 px detail rails in dark and
  light themes.
- Rebuilt the Overview around four interactive KPI tiles, a 24-request latency
  chart, grouped diagnostic and error previews, and a full-width evidence
  table. Shared status glyphs, cards, list rows, segmented summaries and
  container-query breakpoints are documented in `DESIGN.md`.
- Added a self-hosted `@fontsource-variable/inter` dependency so the dashboard
  font is served locally and the existing CSP still blocks external assets.
- Improved dashboard keyboard access: the mobile drawer now moves and restores
  focus, supports Escape, marks the main panel inert while open and keeps the
  closed sidebar out of the tab order. Search fields and filter selects draw
  the focus ring on their wrapper so the inner controls can suppress their own
  outline. Decorative separators and timeline branches are hidden from
  assistive technology, span rows expose their selected state, and all
  meaningful text meets WCAG AA contrast in both themes.
- Live tables hold buffered SSE refreshes while a row is under the pointer, so
  arriving requests cannot move the row being read. The refresh applies as soon
  as the pointer leaves the row.
- Motion follows the OS preference again: transitions and the skeleton shimmer
  run normally by default and collapse only under
  `prefers-reduced-motion: reduce`.

### Fixed

- Command-menu request filters now apply when the Requests page is already
  mounted, and browser back/forward keeps the visible filters in sync with the
  URL.
- Command-menu focus returns to a visible control after navigation, a collapsed
  desktop sidebar or a closed mobile drawer. IME composition no longer runs
  commands or interferes with candidate selection, and the command search
  field shows a focus indicator again.
- The mobile command menu labels its sidebar action as opening or closing the
  navigation drawer, the desktop-only sidebar preference is hidden below
  901 px, and the drawer uses the dynamic viewport height.
- Dashboard keyboard handling no longer collapses the sidebar while a text
  field is focused or the command menu is open, and opening the command menu
  closes the mobile drawer first.
- Comparison lists no longer paint a zero regressed count in the error colour.
- Request, trace and error tables now scroll horizontally inside their cards on
  narrow screens instead of clipping columns, and the duplicated occurrence
  table is hidden in the mobile error summary.
- Dashboard navigation now resets the inset content scroller instead of the
  non-scrolling window, so detail pages open at the top.
- Widening the mobile drawer to desktop moves focus to the active navigation
  item rather than dropping it to the document body.
- `JsonView` honours caller height limits again, and error groups no longer
  render empty occurrence tables on later result pages.
- Live refresh counts telemetry events locally so a reset collector sequence
  cannot stall updates.
- Two overlapping `stacknext dev` runs can no longer start duplicate
  collectors for the same project. A stale lock from a crashed run is reclaimed
  on the next start.
- Cleanup failures now keep the runtime state instead of reporting a successful
  shutdown, and `stacknext uninstall` preserves saved regression data while the
  recorded process is still alive.
- The `.stacknext/.gitignore` file is created before the runtime token is
  written and is kept while other runtime files remain, so `git add` cannot
  expose them.

## [0.6.1] - 2026-11-03

A packaging fix for the first public release.

### Fixed

- Corrected the install command in the published package READMEs to use
  `@stacknext/cli`. The `0.6.0` bootstrap archives still referenced the
  unavailable unscoped `stacknext` package.
- Aligned all ten package versions and rebuilt the archives so the published
  files match the tagged source.

## [0.6.0] - 2026-11-03

This is the first public package release. The project, packages, CLI, config,
runtime directory, cookies, MCP tools and agent skill are named **StackNext**.

### Added

- Ten publishable packages: `@stacknext/cli`, `@stacknext/core`,
  `@stacknext/diagnostics`, `@stacknext/regression`, `@stacknext/next`,
  `@stacknext/drizzle`, `@stacknext/prisma`, `@stacknext/playwright`,
  `@stacknext/mcp` and `@stacknext/dashboard`.
- Deterministic diagnostic findings for repeated SQL shapes, slow spans,
  repeated external HTTP calls and error fingerprints, shared by the CLI,
  dashboard, export and MCP.
- Instrumentation coverage statuses based on the current sample, with explicit
  `not-observed` and `unknown` semantics and no composite percentage.
- Playwright-linked runtime regression capture with verified trace correlation,
  immutable runs and baselines, deterministic comparisons and optional
  `--fail-on` gating.
- `stacknext uninstall` with a dry-run plan, `--yes`, `--keep-config`,
  `--remove-data` and JSON output. Generated files are removed only when their
  contents still match the StackNext template.
- External consumer smoke validation that installs real archives in Next.js 15
  and 16 projects with npm and pnpm.
- Package archive validation for version alignment, exports and declarations,
  README/LICENSE, executable permissions, secret patterns, unresolved
  workspace ranges, forbidden files and size.
- Manual release workflow with npm trusted publishing, provenance, environment
  approval and a dry-run mode.
- Compatibility, installation, uninstall, troubleshooting and release docs,
  contributing/security/support/conduct policies and GitHub issue/PR templates.
- An edge-safe `@stacknext/next` export so Next.js 15 webpack can compile
  instrumentation without bundling Node-only transport code.

### Changed

- Renamed public packages to the `@stacknext/*` scope and the CLI package to
  `@stacknext/cli` (the command remains `stacknext`).
- Renamed configuration to `stacknext.config.json`, runtime state to
  `.stacknext`, environment variables to `STACKNEXT_*`, MCP tools to
  `stacknext_*` and the agent skill to `stacknext-debugging`.
- The CLI now writes `.stacknext/run.json` and `.stacknext` records with private
  permissions and removes runtime state on clean shutdown.
- `stacknext dev` starts the child in its own process group on Unix and uses
  `taskkill /T /F` on Windows, so shutdown stops the Next.js child as well as the
  CLI.
- JavaScript projects receive `instrumentation.js`; TypeScript projects receive
  `instrumentation.ts`. Existing instrumentation is never overwritten.
- `init` reports `@stacknext/next` installation separately from the optional
  adapter packages and remains idempotent.
- Next.js 15 and 16 are both part of the compatibility matrix.
- Node.js engine remains `>=20.9.0`; release validation covers Node.js 22, 24
  and 26.

### Fixed

- Next.js 15 webpack `UnhandledSchemeError`/module resolution failures caused by
  Node built-ins in the instrumentation dependency graph.
- Stale `.stacknext/run.json` files and orphaned Next.js children after process
  shutdown.
- Generated instrumentation detection across TypeScript and JavaScript
  templates, including CRLF files.
- Inaccurate MCP prompt count and stale version references in documentation.

### Security

- Preserved the loopback-only collector, bearer-token ingestion, dashboard
  session cookie, Host/Origin/`Sec-Fetch-Site` checks, CSP and security headers.
- Preserved two-layer redaction and the prohibition on request/response bodies,
  headers, cookies, URL query values, SQL bind parameters and Playwright
  artifacts.
- Added package archive secret scanning and forbidden-path checks.
- Added explicit guidance for reporting vulnerabilities privately.

### Breaking changes

- The package scope is `@stacknext/*` and the CLI is `stacknext`.
- Configuration and runtime paths are `stacknext.config.json` and `.stacknext`.
- Environment variables use the `STACKNEXT_*` prefix.
- MCP tool names and the agent skill directory changed accordingly.
- CommonJS consumers are not supported. All packages are ESM-only.
- Next.js 14 and earlier are not supported.

### Known limitations

- Next.js Edge runtime and the Pages Router are unsupported.
- Drizzle query durations are unavailable through its logger API and are
  reported as `null`, not zero.
- Captured Playwright runs require one worker; parallel correlation is not
  verified.
- Regression comparisons are deterministic evidence, not statistical tests, and
  `inconclusive` is not a pass.
- Redaction is pattern-based, not a formal secret scanner.
- `@opentelemetry/sdk-trace-base` and `@opentelemetry/sdk-trace-node` remain on
  2.12.0. Upstream deprecates them in favor of `@opentelemetry/sdk-trace@3.0.0`,
  which requires Node.js 22.15 or newer; StackNext keeps its Node.js 20.9 floor
  for this release. There is no known vulnerability or runtime defect.
- `0.6.0` is bootstrapped from a local authenticated npm session because npm
  cannot configure trusted publishing before a package exists. It therefore has
  no provenance; trusted publishing and provenance apply from `0.6.1` onward.
