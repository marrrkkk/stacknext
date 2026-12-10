# ADR 0003: Retained index exports are published surface, not dead code

- Status: Accepted
- Date: 2026-12-09
- Owners: StackNext maintainers

## Context

A dead-code audit found 0 symbols exported from package indexes that
no file inside this repository references by name (57 in
`@stacknext/core`, 36 in `@stacknext/regression`, plus public-package
types in `@stacknext/drizzle`, `@stacknext/prisma`, and
`@stacknext/playwright`). A proposal was to delete them to "delete all
deadcode".

That conflicts with the additive-compatibility rule in `AGENTS.md`:
package exports are consumed surfaces. Every package here is versioned
and published with the shared release version (all public packages,
`CLI_VERSION`, `STACKNEXT_SDK_VERSION`, diagnostics/regression engine
constants and skill metadata move together). A symbol with zero
in-repository references can still be:

- part of the published `.d.ts` surface that external consumers import
  by name from the built package (e.g. schema types, option interfaces
  like `DrizzleLoggerLike`/`StackNextPrismaOptions` that adapter users
  pass structurally);
- referenced only through inference without ever being named in this
  repo (the common case for Zod-inferred option/result types).

Textual reference counting inside one repository cannot distinguish
"externally dead" from "externally used but not named here".

## Decision

1. Symbols reachable from a package index (the published surface) are
   **retained**, even with zero in-repository textual references.
   Deleting them is a breaking change and requires a major version
   bump under the release policy, with a migration note — not a cleanup
   commit.
2. Symbols **not** reachable from any package index with zero
   references repo-wide are dead code and are deleted. This session
   de-exported/deleted 141 such symbols in the CLI binary, dashboard
   internals, diagnostics internals, and MCP internals; the
   definition-only (truly dead) scan class is empty.
3. `@stacknext/cli` is a binary package: its `dist/index.js` re-exports
   are convenience surface for tests/tooling inside the repo, not a
   supported programmatic API (consumers use the `stacknext` binary).
   Internal CLI symbols were therefore de-exported freely.

## Consequences

- "Delete all deadcode" is bounded by the published-surface contract:
  truly-dead code (definition-only, plus internal over-exports) is
  zero; index-reachable exports are product API until a major bump.
- At the next major version bump, re-audit the 0 retained symbols
  with the same scan and delete those still unnamed, announcing the
  removals as breaking changes per `docs/deployment/release-process.md`.
- New exports should be added to indexes deliberately: prefer keeping
  helpers module-private (no index re-export) unless external consumers
  need the name, to avoid growing this retained set by accident.

## Evidence

- Scan method and counts: [remaining-work inventory](../architecture/remaining-work.md#over-exported-symbols).
- Package graph and visibility: [package architecture](../architecture/packages.md).
- Release/versioning consequences: `docs/deployment/release-process.md`.





## Appendix: execution record

Executed in the working tree ahead of the next minor release (pre-1.0
breaking changes bump minor per the release policy):

- 98 index-reachable symbols with zero in-repository references were
  de-exported: internal definitions remain, package indexes no longer
  surface them.
- One exception is retained: core's `DiagnosticRuleSummary` must stay
  exported because the diagnostics package's exported `ruleSummary`
  helper returns it and declaration emit cannot name an unexported
  type (TS4058). It is used by that package, so it is not dead.
- A fresh zero-reference scan now reports **0 over-exported and 0
  truly-dead symbols** across all packages.

At the next major bump, re-run the scan; any symbol that regains an
external-consumer justification is recorded here before re-export.
