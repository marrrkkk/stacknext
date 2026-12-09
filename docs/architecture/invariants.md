# Invariants, properties and performance evidence

This page records the load-bearing invariants of the system, how each was
attempted to be falsified, and what happened. "Proven" here means: a
seeded property test (see `packages/core/test/property-support.ts`, mirrored
per package) runs thousands of generated cases against the invariant on
every `pnpm test`, plus a shadow model or brute-force oracle written from
the documented contract in [boundaries](boundaries.md) where an oracle is
feasible. It is not a formal proof in a proof assistant; it is the
strongest evidence this codebase can produce per commit. Historical bugs
are named where a property now guards them.

## Store (`packages/core`)

Guard: `packages/core/test/store-properties.test.ts`.

| Invariant | Status | Evidence |
| --- | --- | --- |
| After every ingest, `spanCount <= maxSpans`, `errorCount <= maxErrors`, `databaseQueryCount <= maxDatabaseQueries` | Proven | Model differential, 24 seeds × 70 ops |
| `received == stored + capacityDrops + retentionDrops` per kind when no duplicates are generated | Proven | Accounting property; duplicates are modelled in the differential test |
| Duplicate spans replace in place and refresh eviction recency; duplicate error/query ids are ignored first-wins | Proven | Shadow-model differential (independent array implementation) |
| Retention prune scans oldest-first, skips pinned traces, stops at the first non-expired non-pinned record | Proven | Shadow model |
| Capacity eviction removes the oldest non-pinned record, else the oldest pin; the cap always wins | Proven | Shadow model |
| Pins: at most 50, newest-first, unknown/invalid trace is a no-op, overflow counted in `pinnedDrops` | Proven | Differential + deterministic 60-pin test |
| Reads never serve stale caches after mutation (regression a692f9b) | Proven | Freshness property: summary/list/snapshot reconcile after every op; rebuild-equivalence test |
| Incremental store ≡ store restored from its own export, for summary/lists/errors/traces/snapshot | Proven | Rebuild-equivalence property |
| Slow flags are correct under interleaved thresholds, including >4 distinct thresholds (regression 33b4a66 LRU bound) | Proven | Threshold-interleave property |
| `getErrorGroups(limit)` is exactly the capped prefix of `listErrors` groups | Proven | Property over limits incl. 0/negative/NaN |
| Revision never decreases | Proven | Differential check per op |

## Error-to-request correlation

Guard: brute-force oracle inside `store-properties.test.ts` (the original
linear scan re-stated from the pre-optimization contract) plus a
window-boundary test. The optimized index (route lists sorted by
timestamp, per-method splits, binary-search nearest neighbour) must be
indistinguishable from the scan: target = `requestPath ?? route`; match on
request route, error route, or any span route; method filter when the
error carries one; window `<= 30,000 ms` inclusive; nearest timestamp wins;
ties keep the earliest-inserted request. Counterexample search: 16 seeds ×
quantized timestamps forcing exact ties. Status: **proven** against the
oracle.

## Redaction and normalization (`packages/core`)

Guard: `packages/core/test/redact-properties.test.ts`.

| Invariant | Status |
| --- | --- |
| `stripUrlQuery` equals the WHATWG-URL-plus-split oracle (the pre-optimization implementation) on generated URL-like strings, incl. ports, userinfo, dot segments, escapes, unicode | Proven (10k cases) |
| `stripUrlQueryInText` equals the two-regex oracle | Proven (6k cases) |
| `redactText` is idempotent | Proven |
| Every planted secret shape (bearer, JWT, GitHub, Slack, AWS, `sk-`, Stripe keys, URL userinfo, `password=`) is absent from output | Proven |
| Sensitive/header/query keys are always `[redacted]`; attribute/array/depth caps and non-finite→null hold | Proven |
| Truncation bound is exactly `slice(0, cap)` + `… [truncated]` | Proven |

Investigated, not a violation: a secret embedded in a route **path
segment** is captured as route text by design. The contract strips query
values, fragments and credentials (`apps/docs/privacy.mdx`); it does not
treat path segments as secret-bearing, and no redactor can distinguish a
token-looking segment from a real route.

## Diagnostics (`packages/diagnostics`)

Guard: `packages/diagnostics/test/invariants.test.ts`.

| Invariant | Status |
| --- | --- |
| Same snapshot + options ⇒ byte-identical report | Proven |
| Finding id set and counts are invariant under snapshot array permutation | Proven |
| Counts reconcile (`total == findings.length`, per-dimension sums, unique ids) | Proven |
| Evidence is bounded and secret-free under hostile inputs (20k SQL, 5k routes, secrets in queries/userinfo/literals/messages): no finding string > 2,000 chars, `sqlFingerprint` is an 8-char hash, `sqlPreview` ≤ 500 | Proven — **counterexamples found and fixed** (below) |
| Null query durations are never coerced to zero or reported as slow | Proven |
| Raising `repeatedQueryMin` only removes N+1 findings | Proven |
| `maxFindings` caps the list and counts describe the capped list | Proven |
| `NEXT_NOT_FOUND` control-flow errors produce no error-fingerprint evidence | Proven |

Counterexamples found by the hostile-input property and fixed:

1. `evidence.queries[].sqlFingerprint` carried the full normalized SQL
   shape (50,007 chars in the probe), violating bounded evidence. It is
   now a bounded hash (`fingerprint(['sql-shape', shape])`, diagnostics
   format v2 / rule-set v3); display text remains the existing bounded
   `sqlPreview`, and dashboard grouping/navigation compare hashes.
2. Slow-request `detail` interpolated a raw span name, bypassing the
   `safeSpanName` defense-in-depth sanitizer used by sibling code paths.
   It now goes through `safeSpanName`. `databaseSystem`/`operation`
   evidence fields are likewise capped and re-sanitized in the engine.

## Regression (`packages/regression`)

Guard: `packages/regression/test/invariants.test.ts`.

| Invariant | Status |
| --- | --- |
| Comparison is deterministic and does not mutate inputs | Proven |
| Identical sides produce zero regressions/improvements | Proven |
| Matching uses stable keys: ids, sample order and timestamps do not affect metric statuses or summary | Proven |
| Raising duration thresholds (ms or %) only removes regressions | Proven |
| Extreme duration changes flip regressed→improved under baseline/candidate swap | Proven |
| Any incomplete sample forces its scenario to `inconclusive` with a recorded reason | Proven |
| Environment drift forces `inconclusive` unless `ignoreEnvironment` is set | Proven |
| Null query durations yield `inconclusive`/`unmeasured` metrics, never zero or regressed | Proven |
| `verifyTraceCorrelation` verifies iff trace id matches (case-insensitive) and some span's parent is the injected span (case-insensitive) — never by time proximity | Proven (fuzz + targeted) |

Investigated: the correlation predicate accepts **any** span kind
parented to the injected span, where the prose contract says "a server
span". A non-server span with a remote parent still proves the injected
context reached the server process, so the predicate is sound evidence;
the implementation is kept and this page records the precise predicate.

## Performance evidence

Measured on this machine (Node 24), same scripts before/after:

| Workload | Before | After | Factor |
| --- | --- | --- | --- |
| Direct store ingest, 4,120 spans (`profile-store`) | 248 ms | ~150 ms | 1.7× |
| Capacity churn, 5,000 single-span ingests past cap | 1,304 ms | ~200 ms | 6.5× |
| `getTrace` on a 5,000-span store | 2.13 ms | 0.51 ms | 4.2× |
| `getDiagnosticSnapshot` with untraced errors | 26 ms | ~7 ms | 3.7× |
| Summary cold after churn script | ~55 ms | ~6 ms (isolated) | — |
| Diagnostics report, direct engine, 400 traces | 34 ms | 23 ms | 1.5× |
| `getDiagnosticSnapshot` warm | 2.25 ms | 0.75 ms | 3× |
| HTTP benchmark ingest (`pnpm benchmark:diagnostics`) | 6,283 spans/s | 6,896 spans/s | 1.1× (loopback-transport bound) |
| Repeated `/api/export` at one revision | ~50 ms p50 | ~17 ms/request | ~3× (transfer-bound floor) |
| Ingest transport floor (empty POSTs, 40×) | — | 250 ms of 311–340 ms full | caps HTTP ingest speedup at ~1.3× regardless of server work; see [remaining-work](remaining-work.md) |

No honest 100× end-to-end claim survives measurement: the remaining
benchmark costs are loopback HTTP, JSON serialization and JIT warm-up,
not the algorithmic hot spots (quadratic eviction scans, per-error linear
correlation scans, repeated span sorting, uncached full-shape SQL
evidence) that were removed. Normalization/redaction dropped from ~23%
of ingest CPU to ~2% after the exact-semantics fast paths (combined
secret precheck, scheme-less URL shortcut, canonical-URL shortcut,
per-key classification cache), each guarded by the oracle properties
above.

## Dead code removed

Verified single-reference exports (definition-only references across
packages, apps, scripts, docs and tests) were deleted, including
`listAllSnapshots`'s undocumented neighbours in core, CLI helpers
(`caseFormatVersion`, `registryTraceLookup`, `isLoopbackHostname`,
`STACKNEXT_CLI_VERSION` alias), dashboard components (`SectionTitle`,
`formatUptime`, `statusTone`, `queryOffset`, three regression helpers),
diagnostics alternates (`spanEvidence`, `routeTraceStats`,
`deepestErrorSpanForTrace`) and regression wrappers
(`capturedFindings`, `environmentDifferencesOf`, unused type aliases and
`REGRESSION_ID_PATTERN`). `listAllSnapshots` stays: it is documented in
`packages/core/docs/snapshots.md`. Every package now passes
`tsc --noUnusedLocals --noUnusedParameters`.

## File-size splits

| File | Before | After |
| --- | --- | --- |
| `packages/diagnostics/src/rules.ts` | 1,238 | 40-line barrel + `rules-shared.ts` (261), `rules-n-plus-one.ts` (195), `rules-slow.ts` (332), `rules-http.ts` (194), `rules-errors.ts` (369) |
| `packages/dashboard/src/components/ui.tsx` | 1,757 | 11-line barrel + 11 modules under `components/ui/` (40–310 lines each) |
| `packages/mcp/src/server.ts` | 1,755 | 119-line entry + `tool-helpers.ts`, `tools-telemetry.ts`, `tools-diagnostics.ts`, `tools-regression.ts`, `tools-snapshots.ts`, `tools-cases.ts`, `prompts.ts` |
| `packages/cli/src/collector/server.ts` | 2,219 | HTTP helpers extracted to `collector/http.ts` (331); the handler-closure stays together because routes share collector state |
| `packages/core/src/store.ts` | 1,433 | Index construction, request building and correlation extracted to `store-index.ts` (378); the store class keeps state, mutation, caps and read APIs |

## Exhaustive small-state verification (machine-checked)

`pnpm verify:store-model` (`scripts/verify-store-model.mjs`) is an
executable state-machine checker, not a sampled test: it BFS-explores
**every reachable state** of an independent spec model of the store
contract (ingest/replace/dedup, retention prune with pin protection,
capacity eviction, pin registry, revision accounting) over a fixed
10-action alphabet until the state space closes, asserts the
invariants below on **every transition** (36,560 transitions over
3,656 states at depth 40, identical counts at depth 14 — the space is
fully explored, not truncated), and replays each visited state's
representative action sequence against the real `TelemetryStore`,
requiring identical observable state (counts, stats, pins, revision,
per-trace presence):

- boundedness: spans/errors/queries/pinned never exceed caps;
- accounting identity per kind: received = stored + capacity drops +
  retention drops (+ span replacements / duplicate suppressions);
- pin integrity: a pinned trace always retains at least one record;
- revision advances exactly when the real store advances it.

Scope limits, stated plainly: derived error/query caps floor at 100 in
the real store, so exhaustive exploration covers span capacity fully
(cap 4) but error/query capacity only via dedup/prune; the pin cap is
scaled to the 2-trace pool (real cap 50 is covered by the seeded
property suite); record ages are bucketed fresh/expired, which is
exact for this alphabet because the clock step (1500 ms) exceeds the
retention window (1000 ms). To close the production-cap gap, the
checker also runs deterministic saturation walks plus seeded 400-step
random walks that cross the real error/query caps (100) with pins and
advances, comparing model vs real store after every operation
(1,420 steps, all agreeing). This is exhaustive checking of a faithful
small model plus differential replay and production-cap walks —
stronger than sampled properties for the covered semantics, still not
a proof about the unbounded production state space.

## Remaining work

Historical-fix mapping, large-file dispositions, hardcoded-constant
classes, export audit, and the measured 100× bound live in
[remaining-work](remaining-work.md). Anything listed there as deferred
or justified is explicitly not claimed complete.

## Related

- [Architecture boundaries](boundaries.md)
- [Architecture overview](overview.md)
- [Remaining-work inventory](remaining-work.md)
- [Testing strategy](../testing/testing-strategy.md)
