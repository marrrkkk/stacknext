# Shared conventions

Single source for the rules the `reviewer` and `create-pr` skills enforce.
The full contract is the root [AGENTS.md](../../AGENTS.md) plus the nearest
package `AGENTS.md`; this file distills the reviewable parts. When this
file and AGENTS.md disagree, AGENTS.md wins — fix this file in the same PR.

## Hard rules (review gates, not suggestions)

- **Local-only, native runtime.** Bind `127.0.0.1`/`localhost`, reject other
  hosts. Ingest needs the bearer token; reads accept token or session
  cookie. Keep Host/Origin/`Sec-Fetch-Site` checks, CSP and security
  headers. No remote transport, cloud service, outbound telemetry, managed
  container runtime, or `--docker`/`--native` flags.
- **Validated, bounded, redacted.** Zod-validate ingest envelopes; cap
  bodies/counts; keep store limits and drop counters. Never block a request
  on network I/O. Redact in the app before enqueueing and again in the
  collector. Never capture bodies, headers, cookies, URL query values or
  fragments, SQL bind parameters, Playwright artifacts, or machine/user
  identifiers. A new captured field needs both redaction layers, privacy
  docs, and secret-leak tests.
- **Evidence, not guesses.** No composite coverage score; `not-observed` /
  `unknown` never prove breakage. Diagnostics are deterministic, bounded,
  never confirmed root causes. Regression correlation only via injected
  trace id + parented server span; no time-window fallback. Ambiguous
  correlation is `incomplete` and forces `inconclusive`. No LLM provider,
  source edits, SQL/EXPLAIN, index advice, or alerting.
- **Immutable local storage.** Records under `.stacknext` keep `0700`/`0600`,
  atomic writes, explicit caps. Never auto-delete manual records, upload
  them, or overwrite without an explicit request.
- **Read-only MCP.** Every tool stays `readOnlyHint: true`; the client only
  GETs loopback URLs; stdout is protocol-only. Tool names, arguments and
  annotations are stable; response metadata may only grow additively.
- **Supported surface only.** Next.js 15/16 App Router on Node.js. No Edge,
  Pages Router, or production claims. Preserve `instrumentation.ts`,
  middleware, proxy and `next.config`. `registerStackNext()` yields to an
  existing OpenTelemetry provider; manual helpers never create a second SDK.
- **Additive compatibility.** CLI names/flags/JSON/exit codes, MCP tools,
  package exports, wire/storage formats, config fields and public URLs are
  consumed surfaces. Change additively or bump the format/engine version.
- **Generated files are read-only.** Never hand-edit
  `packages/cli/docs/packages.md`, `apps/www/content/changelog.generated.ts`,
  `packages/cli/skills/` copies, `dist/`, `.next/`, or build output. Edit the
  canonical source, then run the documented sync (`pnpm docs:sync`,
  `pnpm changelog:sync`).
- **Docs are distributed.** Package reference is canonical in
  `packages/<package>/docs/`; root `docs/` is contributor knowledge;
  `apps/docs/` is the public guide; `apps/www/DESIGN.md` owns website design.
  Do not copy one surface into another.

## Commits and pull requests

- One focused PR per change. Small commits: each commit is one logical step
  a reviewer can revert on its own. Never land one giant commit or one
  giant mixed-concern PR.
- Size guide: aim for under ~400 changed lines excluding generated files,
  lockfiles and snapshots. Larger PRs must justify the size in the body or
  be split (runtime vs docs vs refactor; behaviour change separate from
  refactor unless the refactor is required for the change).
- Squash merge: the PR title becomes the commit on `main` and the release
  planner parses it, so the title must be valid even when branch commits
  are not:

  ```text
  <type>(<scope>)!: <imperative summary>
  ```

  Types: `feat`, `fix`, `perf`, `revert`, `docs`, `test`, `chore`, `ci`,
  `build`, `refactor`. Scope is optional but preferred (`cli`, `core`,
  `dashboard`, `docs`, `release`, `www`). Imperative mood, lowercase after
  the colon, no trailing period, subject ≤72 characters. Add `!` or a
  `BREAKING CHANGE:` footer for incompatible changes. Examples:
  `feat(cli): add snapshot export command`,
  `fix(core): keep redacted query values out of exports`.
- Release impact: `feat` → minor; `fix`/`perf`/`revert` → patch; breaking →
  minor before 1.0.0, major after; other types do not release.
  `Release-As: x.y.z` forces a version and is used only when the
  commit-derived version is wrong.
- Changelog: record every user-visible change under `## [Unreleased]` in
  root `CHANGELOG.md` with Keep a Changelog groups. No nested lists, fenced
  code blocks, or relative links in entries.
- Fill `.github/pull_request_template.md`: summary, type, exact verification
  commands and results, compatibility/privacy implications, checks that
  could not run, and follow-up work. Never claim a check passed without
  running it.
- Never commit `dist`, `.next`, `.stacknext`, `release/`, logs, local
  databases, or secrets. Tokens live only in `.stacknext/run.json` (0600).

## Verification gate

Default for every change, from the repo root:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check:docs
```

Add by surface (full matrix in `docs/testing/testing-strategy.md`):

- `pnpm test:e2e` after build — runtime, CLI, collector, dashboard, MCP,
  regression or snapshot changes
- `pnpm test:packages` — package metadata, exports, docs or archives
- `pnpm test:consumer --next 16.4.3 --pm npm --skip-build` — external installs
- Mintlify `validate`/`broken-links` from `apps/docs/` — public docs changes
- Benchmarks — performance-sensitive runtime code
- Redaction verification — any captured-data change; the documented fake
  secrets must never appear in output

`pnpm build` is required before e2e and benchmarks. Stop `stacknext dev`
with SIGINT/SIGTERM so `.stacknext/run.json` is removed, and check for
orphaned `next dev` processes on ports 4400–4424.
