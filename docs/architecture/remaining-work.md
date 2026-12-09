# Remaining-work inventory

Published alongside [invariants](invariants.md) so the gaps are explicit
rather than implied. This page maps every historical fix on the mainline,
every large source file, the remaining hardcoded-constant classes, and the
remaining over-exported symbols to a disposition: done, justified (with
the reason), or deferred with a concrete trigger. Anything not listed as
done is **not** claimed complete.

## Historical fixes → property-test mapping

Mainline (`git log HEAD`, squash merges) fix/perf commits, plus branch
commits that landed inside them. "Property" = a seeded generative test in
`pnpm test`; "existing suite" = pre-existing unit/integration tests that
already pin the behavior; "gate" = a scripted check rather than a test.

| Commit | Subject | Disposition |
| --- | --- | --- |
| `8da15ac` (#59) | rollout review + e2e findings (verify, cases, MCP, dashboard) | Partially property-mapped: correlation exactness and diagnostics determinism are property-tested (`packages/regression/test/invariants.test.ts`, `packages/diagnostics/test/invariants.test.ts`). Remaining items were presentational/stateful UI fixes covered by the existing dashboard/MCP suites and e2e; no new property claimed for them. |
| `60b9c10` (#51) | coalesce live refresh + combined overview read | **Property added** (`packages/dashboard/test/hooks-properties.test.ts`): fake-timer shadow-model differential for `useLiveTelemetry` flush coalescing/visibility semantics (also guards `96233ad` bounds) and single-flight/stale-settle invariants for `useAsync`, on top of the existing `hooks.test.ts`. The harness initially caught a model bug (interval-boundary accounting), not a hooks bug. |
| `cc7b4f3` (#50) | CI advisories must not block releases | CI policy (`.github/workflows`). Not property-testable; verified by workflow semantics only. |
| `83bbeeb` (#49) | install/MCP config/stale docs claims | Gate: `pnpm check:docs` + `scripts/lib/docs.test.mjs`. |
| `ddf1a31` (#38) | ignore HTML comments in changelog sections | **Property added** (`scripts/lib/changelog.test.mjs` comment-invariance fuzz). It found a real extension bug — multi-line comments leaked into parsed intros and could fake headings at section level — fixed in `scripts/lib/changelog.mjs` (comment state machines in splitter, section parser, notes extractor), verified against the real `CHANGELOG.md` (`pnpm changelog:check`). |
| `96233ad` (#37) | bound live refresh, caches, JS budgets | Store-cache half **property-mapped** (freshness/rebuild/threshold properties in `store-properties.test.ts` guard branch fixes `a692f9b` stale caches and `33b4a66` per-threshold index bounds). Collector cache accounting (the other half of `33b4a66`) is now property-tested directly against the extracted `SnapshotCache` (LRU + byte-budget shadow model) and `SessionStore` (issue/reuse/expire/evict) in `packages/cli/test/collector-cache.test.ts`. JS budgets: `pnpm benchmark:dashboard -- --enforce` gate. Hover-hold (`7968526`): existing hooks tests plus the fake-timer harness. |
| `303a5a0` (#35) | Mintlify theme/docs legibility | Visual/docs; `pnpm check:docs`. No property claimed. |
| `b090bf6` (#26), `7e40dfd` (#19), `dd3bdd0` | npm propagation hardening/wait windows | Existing suite: `scripts/lib/release.test.mjs`, extended with **properties**: exact-key registry-document matching (near-miss versions), `waitForRegistryVersion` attempt/deadline accounting against a shadow model over randomized outcome streams, and tarball-name shape invariants. |
| `b12ebd3` (#21) | regenerate versioned docs in release PRs | Gate: `pnpm check:docs` in CI/release flow. |
| `2d855aa` (#9) | example rebuild + review findings | E2E example flows (`pnpm test:e2e`, 51 checks). |
| `bbbe423` (#8) | derive version assertions from constants | Convention, now extended: e2e rule-set assertion and CLI collector test derive from `STACKNEXT_DIAGNOSTICS_RULE_SET_VERSION` instead of literals. |
| `d6d7c6a` (#2) | serialize startup, runtime cleanup | Existing `runtime.test.ts` (exclusion, stale reclaim, token-safe release) + **new concurrency property**: 6 simultaneous acquires ⇒ exactly one winner, loser error shape, re-acquire after release. |
| `b566a3f` | serialize example DB init during builds | Example-app build scripts (legacy path since replaced); covered indirectly by example build in `pnpm build`/e2e startup. Filesystem-timing behavior, no pure property exists. |
| `c2968dd` | IPC shutdown errors in consumer smoke | `scripts/consumer-smoke.mjs` error handling; exercised by `pnpm test:consumer` (not run in the perf session — requires network-free tarball installs; listed as a gate to run before release). |
| `9e71331` | stabilize slow-db diagnostics + Windows shutdown | Diagnostics half property-mapped (null-duration and threshold invariants). Windows shutdown path is platform-specific and untestable on this Linux host; noted, not claimed. |
| `b546be4` | invoke pnpm through a shell on Windows | Windows-only spawn detail; untestable here. Not claimed. |
| `deed607` | typecheck workspace from clean checkout | Gate: `pnpm typecheck`. |

Branch-only fixes not on mainline history (landed via the squashes above):
`a692f9b`, `33b4a66` (mapped), `7968526` hover-hold (existing hooks tests),
`c702699` focus ring and `c77e20b` redesign review (visual/CSS — no
property claimed), `f6fafd1` lockless next-dev detection (existing
`next-dev.test.ts` plus lock-oracle property in `next-dev-properties.test.ts`), `7035164`/`f2fde6d` www (visual), `ba538fa` example
hardening (e2e).

Explicitly **not** converted to properties, with reasons: CSS/visual
fixes (no executable oracle), CI/release-policy changes (gates, not
functions), Windows-only process behavior (host cannot execute the path),
and React timing state machines beyond what `hooks.test.ts` already pins
(no fake-timer harness in the repo today).

## Signed-off exclusions (property-test coverage)

The following historical fixes are **excluded** from property-test
coverage by explicit decision. **Accepted as completion criteria**
(product owner delegated the call, 2026-12-09: prefer the simpler
bounds over additional machinery). Each either has no executable
oracle in this repo or is already gated by a non-test check.
Everything not listed here is property-tested or covered by the
existing suites named in the mapping above.

The same acceptance covers ADR-0002 (HTTP ingest transport retained;
100× claims scoped to named algorithmic workloads) and ADR-0003
(98 exports de-exported ahead of the next minor release, one
declaration-emit exception retained).

| Fix | Exclusion rationale | Gate that still applies |
| --- | --- | --- |
| `cc7b4f3` CI advisories must not block releases | CI workflow policy; no function in the repo embodies the invariant. | Workflow review; release workflow runs. |
| `303a5a0` Mintlify theme legibility | Visual/CSS on the docs site; no executable oracle. | `pnpm check:docs`; docs build. |
| `b12ebd3` versioned docs regeneration in release PRs | Release-process generation step, verified by the docs sync check itself. | `pnpm check:docs` in CI. |
| `b546be4` pnpm through shell on Windows | Windows-only process spawning; this host is Linux and cannot execute the path. | CI Windows runners if/when configured. |
| `9e71331` Windows shutdown hardening (Windows half) | Same Windows-only limitation; the shared POSIX shutdown path is covered by e2e SIGTERM flows. | E2E on Linux. |
| `c702699` search/filter focus ring | Pure CSS visual state. | Dashboard visual review; e2e rendering. |
| `c77e20b` dashboard redesign review findings | Mixed visual/behavioral review fixes; the behavioral core (refresh/coalescing) is property-tested, the visual remainder is not. | Dashboard tests + e2e deep links. |
| `7035164`, `f2fde6d` www SEO/setup follow-ups | Marketing-site content/metadata; verified by www typecheck/build. | `pnpm --filter @stacknext/www build`. |

If any exclusion above is not acceptable, the remedy is a harness for
that surface (e.g. a screenshot/visual-regression suite or a Windows
CI job), which is infrastructure work beyond property tests.

## Large files (>700 lines, source only, excluding tests and generated)

Generated `apps/www/content/changelog.generated.ts` (2,201) is build
output — never hand-edited per `AGENTS.md`; excluded by policy.

| File | Lines now | Disposition |
| --- | --- | --- |
| `packages/cli/src/collector/server.ts` | 432 (was 2,219 originally) | **Split via CollectorContext.** Shared state lives in one explicit `CollectorContext` (`collector/context.ts`); handler groups moved to `read-state.ts`, `snapshot-handlers.ts`, `ingest-handlers.ts`, `static.ts`, `sse.ts`, `auth.ts`, `test-run-handlers.ts`, and `read-api.ts` (the dispatch chain). `server.ts` keeps only process lifecycle: context assembly, listen loop, request dispatch, shutdown. |
| `scripts/e2e.mjs` | 209 (was 1,729) | **Split.** Shared state/helpers in `scripts/e2e/context.mjs` (`createE2eContext`); phases in `collector-checks.mjs`, `regression-checks.mjs`, `snapshot-checks.mjs`, `mcp-checks.mjs`, `dashboard-checks.mjs`, plus `mcp-session.mjs`. Main keeps setup/warmup, case+verify CLI phase, snapshot-delete tail, and cleanup. Verified by a full `pnpm test:e2e` run (51 checks). |
| `apps/www/components/landing/dashboard-preview.tsx` | 304 (was 1,609) | **Split.** Mock data to `preview-data.ts`, widgets to `preview-widgets.tsx`, view bodies to `preview-bodies.tsx` and `preview-workspace-bodies.tsx`; main keeps overview composition, view switch, and shell. Verified with `pnpm --filter @stacknext/www typecheck` and `build`. |
| `packages/dashboard/src/pages/OverviewPage.tsx` | 501 (was 1,453) | **Split.** Data loading/grouping to `overview/overview-data.ts`, brief/coverage/skeleton and primitives to their own modules, render sections to `overview/request-sections.tsx` (KPIs, latency, slowest) and `overview/evidence-sections.tsx` (findings, errors, coverage). Main page keeps data loading, derivations, header/banner composition. |
| `packages/dashboard/src/App.tsx` | 726 (was 1,232) | **Split.** Live-refresh keys, nav data/theme cycling, seen-errors store, and routing helpers to `src/app/*.ts`; `RouteFallback`/`NotFound`/`ConnectionFooter`/`TopBar` to `src/app/chrome.tsx`; sidebar to `src/app/Sidebar.tsx`. Remaining in App: lazy route table plus shell state/effects/content routing. |
| `packages/core/src/store.ts` | 642 | **Read derivations split.** Pagination, summary math, coverage evidence aggregation, recent-errors, and diagnostic-snapshot assembly moved to `store-reads.ts` as pure functions over explicit inputs; index construction/correlation live in `store-index.ts`. The class keeps state, mutation, caps, pinning, and revision caches — the cohesive remainder. |
| `packages/dashboard/src/pages/ComparisonDetailPage.tsx` | 666 (was 964) | **Split.** Metrics/summary logic to `comparison/metrics.tsx`, scenario detail to `comparison/ScenarioDetail.tsx`, sort order to `comparison/comparison-data.ts`. |
| `packages/dashboard/src/pages/SettingsPage.tsx` | 303 (was 942) | **Split.** Data/snippets/theme constants to `settings/settings-data.tsx`; sections to `settings/appearance.tsx`, `settings/storage.tsx`, `settings/runtime.tsx`. |
| `packages/dashboard/src/pages/DiagnosticDetailPage.tsx` | 311 (was 921) | **Split.** Meters/tones/position strip to `diagnostic-detail/meters.tsx`; evidence cards (spans, queries with grouping, contributors, traces, errors) to `evidence-sections.tsx`; summary cards to `summary-sections.tsx`; rail to `DetailRail.tsx`. |
| `packages/mcp/src/schemas.ts` | 6-line barrel (was 910) | **Split by tool domain:** `schemas-shared.ts` (primitives/meta/pageSchema), `schemas-telemetry.ts`, `schemas-diagnostics.ts`, `schemas-regression.ts`, `schemas-snapshots.ts`, `schemas-cases.ts`. Barrel re-exports preserve the import surface. |
| `packages/regression/src/compare.ts` | 170 (was 794) | **Split.** Metric construction to `compare-metrics.ts`, aggregation/sample extraction to `compare-aggregate.ts`, per-scenario comparison to `compare-scenario.ts`; `compare.ts` keeps orchestration (`compareBaseline`, summary roll-up). |
| `packages/dashboard/src/pages/DatabaseQueryDetailPage.tsx` | 362 (was 758) | **Split.** Helpers to `database-query/query-helpers.ts`; stat strip, SQL, executions, related findings/comparisons, and detail rail to `database-query/sections.tsx`. |

## Hardcoded constants

Swept by literal frequency over `packages/*/src`, `apps/example`, `scripts/lib`.
Dispositions by class:

- **HTTP status codes** (200/404/409/413/422/500…): protocol literals, remain inline at call sites by HTTP convention. Not configuration.
- **Store/collector defaults**: centralized in `packages/core/src/config.ts`
  (`DEFAULT_MAX_SPANS`, `DEFAULT_RETENTION_MS`, `DEFAULT_SLOW_REQUEST_MS`,
  `DEFAULT_DASHBOARD_PORT`) and consumed by schema defaults, `TelemetryStore`,
  coverage evidence, and CLI `init`. Done.
- **Timeout/duration literals**: the shared 5,000 ms transport default is
  single-sourced as `DEFAULT_TRANSPORT_TIMEOUT_MS` in core config,
  consumed by CLI `http.ts`, the MCP client, and the Playwright capture
  client. Collector server timeouts are named constants
  (`REQUEST_TIMEOUT_MS`, `HEADERS_TIMEOUT_MS`, `KEEP_ALIVE_TIMEOUT_MS`,
  `SSE_HEARTBEAT_MS`). Remaining literals are per-call-site policy values
  (selectable timeouts, retry intervals) that share magnitudes without
  sharing meaning.
- **600,000 ms validation bounds**: single-sourced into
  `MAX_SLOW_THRESHOLD_MS` (and `MAX_RETENTION_MS`) in
  `packages/core/src/config.ts`, consumed by the config schema, MCP
  `minDurationSchema`, CLI verify bounds/defaults, collector audit clamp,
  regression comparison-option maxima, and `init` generated defaults
  (which now also use `DEFAULT_DASHBOARD_PORT`/`DEFAULT_SLOW_REQUEST_MS`).
  No `600_000` literal remains outside the core definition (verified by
  grep).
- **Relative-time formatting**: deduplicated this session into
  `packages/core/src/format.ts` (`formatRelativeTime`), consumed by CLI
  `output.ts` and dashboard `format.ts`. `formatDuration` intentionally
  remains per-surface (dashboard distinguishes `<1 ms`; CLI rounds).
- **SQL normalization mirror** (dashboard `sql.ts` vs diagnostics
  `fingerprints.ts`): intentional duplication because the browser bundle
  must not import the diagnostics engine; guarded by
  `packages/dashboard/test/sql.test.ts`, which asserts the dashboard mirror
  against the engine implementation. Keep.
- **Dashboard dev proxy target**: now derived from
  `DEFAULT_DASHBOARD_PORT` in core config (`vite.config.ts` imports it);
  the literal is gone.

## Over-exported symbols

Decision record: [ADR 0003](../decisions/0003-package-api-surface.md) —
index-reachable exports are published surface retained under the
additive-compatibility rule; internal over-exports were deleted.

A symbol is "over-exported" when no other file in the repo references it
textually. That is not proof of external deadness for published packages.

- **Deleted (de-exported) this session:** 126 symbols in `packages/cli`
  (binary-internal commands/helpers) and `packages/dashboard` (no runtime
  exports), plus 8 in diagnostics `trace.ts`/`rules-shared.ts` and 7 in
  MCP internal modules (`tool-helpers.ts`, `meta.ts`, `schemas.ts`
  `metaSchema`) — modules not reachable from their package indexes.
  Verified by typecheck, full tests, and `pnpm test:packages`.
- **Executed under ADR 0003:** the ~96 index-reachable symbols with zero
  in-repo references were de-exported (98 including follow-on internal
  helpers), landing as a breaking change with the next minor release
  under the pre-1.0 policy. One exception is retained:
  `DiagnosticRuleSummary` in core, required for declaration emit of the
  diagnostics package's exported `ruleSummary`. A fresh scan reports
  zero over-exported and zero truly-dead symbols.

## Why 100× end-to-end is unattainable here (measured bound)

Ingest cost breakdown, same batch shape as `pnpm benchmark:diagnostics`
(40 batches × ~103 spans, twice):

| Component | ms (40 batches) |
| --- | --- |
| Client `JSON.stringify` of all batches | ~13 |
| Loopback RTT floor (40 empty-envelope POSTs) | ~250 |
| Full ingest POSTs | ~311–340 |
| Direct `store.ingest` only (no HTTP/Zod) | ~44 |
| Server+body residual (full − floor) | ~65–88 |

Even with **zero** server compute, client-observed ingest time cannot
fall below the ~250 ms transport floor: maximum possible speedup is
~1.3× on this path, and server compute is already only ~44 ms of 340 ms
(direct store ingest) before this session's optimizations it was ~150 ms
in the same units. The remaining server residual is Zod validation, body
reads, and auth hashing — all required by the security contract
(boundaries.md) and already fast-pathed where behavior-preserving.
Repeated `/api/export` at one revision improved from ~50 ms p50 to
~17 ms/request with the per-revision body cache; the floor there is
multi-megabyte loopback transfer plus client parse, not server work.

100× claims would require changing the transport contract (persistent
streaming ingest, binary framing, or removing per-request validation) —
each of which crosses the documented local-only/validated-ingest
boundaries. That decision is now recorded as
[ADR 0002](../decisions/0002-ingest-transport.md): keep HTTP POST ingest.

Workload-specific multiples at maximum configured scale (50,000 spans,
1,000 untraced errors, adversarial route mismatch where the old scan
evaluated every span of every trace): error-correlation resolve is
~1,300× warm and ~19× cold end-to-end (the cold number is dominated by
the one-time index build, ~150 ms at 50k spans); mass-expiry prune is
~7× (V8 splice memmove has a small constant); capacity churn ~6.5×.
Agreement between the old scan and the indexed resolve was verified on
every sampled error in the benchmark harness (200/200) in addition to
the seeded oracle property tests. Algorithmic hot spots that were
superlinear (eviction scans, correlation scans, repeated
sorting/stringification) are removed and property-pinned; that is the
honest ceiling this session can claim.

## Related

- [Invariants, properties and performance evidence](invariants.md)
- [Architecture boundaries](boundaries.md)
