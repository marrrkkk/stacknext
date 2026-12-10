---
title: Commands
description: Complete reference for the stacknext CLI commands and options.
---

# Commands

Run `stacknext <command> --help` for the installed version's exact flags. All
commands run from a Next.js application directory unless stated otherwise.

## `stacknext init`

Configure a project. Writes `stacknext.config.json` and generated
`instrumentation.ts`/`.js` only when absent; never overwrites user files.

| Option | Meaning |
| --- | --- |
| `--install` | Install `@stacknext/next` with the detected package manager. |
| `--agents` | Add or update the managed StackNext block in `AGENTS.md`. |
| `--skip-agents` | Explicitly skip the managed block (the default). |

## `stacknext dev`

Start the loopback collector and dashboard, then run the app's `dev` script.

| Option | Meaning |
| --- | --- |
| `--open` | Open the dashboard in the default browser. |
| `--quiet` | Reduce startup output. |
| `--token <token>` | Use an existing token (16+ characters). |

`dev` writes `.stacknext/run.json` with mode `0600` and removes it on graceful
shutdown. Stop it with SIGINT/SIGTERM, not `SIGKILL`. It refuses to start when
a live Next.js dev server already owns the project; stop that server first so
StackNext instruments the process it starts.

## `stacknext status`

Print the runtime, collector connection and current counts.

| Option | Meaning |
| --- | --- |
| `--json` | Machine-readable output. |

## `stacknext doctor`

Check Node.js, Next.js, the App Router, config, instrumentation, adapters,
dashboard build, runtime file permissions, collector health and first-request
capture. An existing OpenTelemetry provider that owns tracing is a failure,
because StackNext is yielding to it and request spans are not captured.

An `Agents` group also reports optional agent readiness: whether the MCP server
responds, whether an Agent Skill is installed for a detected client, whether the
managed `AGENTS.md` block is present and current, whether version-matched local
package docs resolve, and whether `.stacknext/run.json` exists with mode `0600`.
All five checks are warnings by default because agent setup is optional; the
runtime token is never printed. `--json` keeps the existing
`{ projectName, checks, failures, warnings }` shape and adds the new group to
`checks`.

| Option | Meaning |
| --- | --- |
| `--json` | Machine-readable result with `checks`, `failures`, `warnings`. |

Exit code is `1` when a check fails.

## `stacknext case`

Manage local, append-only investigation cases under `.stacknext/cases`. Each
command appends exactly one event file line; nothing rewrites or truncates
earlier events. Titles and notes are length-capped and passed through the
redactor. Files are `0600` inside `0700` directories; at most 200 cases, 500
events per case and 100 evidence ids per case are retained. Cases are never
uploaded or auto-deleted.

| Command | Meaning |
| --- | --- |
| `case new --title "..." [--hypothesis "..."] [--evidence <kind>:<id>]... [--session <id>]` | Create a case. Evidence kinds: `trace`, `error`, `diagnostic`, `comparison`, `snapshot`. |
| `case add <id> --evidence <kind>:<id> [--note "..."]` | Append one evidence id and, optionally, one redacted note. |
| `case note <id> --text "..."` | Append a redacted note. |
| `case close <id> --status verified\|refuted\|abandoned` | Append a terminal status. |
| `case list` | List cases newest first. |
| `case show <id>` | Show one folded case view. |

Every command accepts `--json` and returns the current `CaseView` or a small
result object. The collector exposes cases read-only at `GET /api/cases` and
`GET /api/cases/:id`; MCP tools `list_cases` and `get_case` are read-only too.
The dashboard's `/cases` pages never write.

## `stacknext verify`

Check one falsifiable claim against bounded, already-captured evidence. No LLM,
source edits, SQL/EXPLAIN or time-window correlation is used; `unverifiable` is
never a pass.

```bash
stacknext verify --trace <id> --expect-status <code> [--json]
stacknext verify --route <route> --since <ms> --max-queries <n> [--json]
stacknext verify --route <route> --since <ms> --max-duration <ms> [--json]
stacknext verify --diagnostic <id> --expect-status <status> [--json]
stacknext verify --trace <id> --expect-status <code> --case <case-id> [--json]
stacknext verify --case <case-id> --json
```

The result contains `claim`, `result`, `checks` (`predicate`, `expected`,
`observed`, `passed`, `evidence`), `revision` and `sampleSize`. At most 20
matching requests are sampled, newest first. Missing evidence, ambiguous
correlation and null query durations produce `unverifiable`. With a predicate, `--case` saves the claim and result on the case; used alone it
re-runs the saved claim. Both append one `verification_added` event.

Exit codes: `0` supported, `1` contradicted, `2` unverifiable. Invalid arguments
and collector failures exit `1` with an error message.

## `stacknext coverage`

Show what the current retention window observed. Evidence, not a score.

| Option | Meaning |
| --- | --- |
| `--json` | Machine-readable `CoverageReport`. |

## `stacknext diagnose`

List deterministic findings or show one finding. The default view opens with a
bounded "What to look at first" brief — findings deduplicated and ranked by
severity, evidence status and recency (never a score). Each finding carries an
additive `action` pointer to the next piece of evidence to open. `--json`
includes both.

| Option | Meaning |
| --- | --- |
| `--id <finding-id>` | Show one finding and its related trace. |
| `--trace-id <trace-id>` | Findings that reference a trace. |
| `--category <category>` | `database`, `http`, `performance`, `errors`, `runtime`. |
| `--severity <severity>` | `info`, `warning`, `error`. |
| `--status <status>` | `observed`, `possible`, `insufficient-evidence`. |
| `--rule <rule-id>` | One of the six rule ids. |
| `--route <route>` | Route substring. |
| `--since <time>` / `--until <time>` | ISO timestamp or epoch ms. |
| `--limit <n>` / `--offset <n>` | Pagination. |
| `-q, --q <text>` | Search text. |
| `--json` | Machine-readable output. |

## `stacknext capture`

Run a test command and save correlated telemetry as a run.

```bash
stacknext capture --name baseline -- pnpm exec playwright test --workers=1
```

| Option | Meaning |
| --- | --- |
| `--name <name>` | Run name. |
| `--project <name>` | Project name override. |
| `--attach` | Require an existing `stacknext dev` collector. |
| `--url <url>` | Attach to a specific loopback collector. |
| `--token <token>` | Token for `--url`. |
| `--json` | Machine-readable result. |
| `--quiet` | Reduce output. |

A successful child with incomplete telemetry exits `3`.

## `stacknext runs`

| Command | Options | Purpose |
| --- | --- | --- |
| `runs list` | `--limit`, `--offset`, `--json` | List live and saved runs. |
| `runs show <run-id>` | `--json` | Show one run and its samples. |

## `stacknext baseline`

| Command | Options | Purpose |
| --- | --- | --- |
| `baseline save <run-id>` | `--name <name>`, `--notes <text>`, `--overwrite`, `--json` | Save a completed run. |
| `baseline list` | `--limit`, `--offset`, `--json` | List baselines. |
| `baseline show <baseline-id>` | `--json` | Show one baseline. |
| `baseline remove <baseline-id>` | `--yes`, `--json` | Permanently remove one baseline. |

`--name` is required. Only a completed run can become a baseline.

## `stacknext compare`

```bash
stacknext compare <baseline-id> <candidate-run-id>
```

| Option | Meaning |
| --- | --- |
| `--json` | Machine-readable result. |
| `--ignore-environment` | Compare despite environment differences (warning retained). |
| `--min-samples <n>` | Minimum verified samples per side (default 3). |
| `--duration-regression-pct <n>` | Default 20. |
| `--duration-regression-ms <n>` | Default 25. |
| `--duration-improvement-pct <n>` | Default 20. |
| `--duration-improvement-ms <n>` | Default 25. |
| `--count-regression-min <n>` | Default 1. |
| `--fail-on <status>` | Exit 1 for `regression`, `inconclusive` or `any`. |
| `--no-save` | Do not persist the comparison. |

Comparisons are report-only by default. `inconclusive` is not a pass.

## `stacknext snapshot`

| Command | Options | Purpose |
| --- | --- | --- |
| `snapshot save` | `--label`, `--json` | Freeze the current sample. |
| `snapshot list` | `--limit`, `--offset`, `--json` | List snapshots. |
| `snapshot show <id>` | `--json` | Show a summary or full payload. |
| `snapshot export <id>` | `-o, --output`, `--stdout`, `--force` | Export redacted JSON. |
| `snapshot import <file>` | `--label`, `--json` | Import and re-redact. |
| `snapshot delete <id>` | `--yes`, `--json` | Delete one snapshot. |

`snapshots` is an alias for `snapshot`.

## `stacknext export`

| Option | Meaning |
| --- | --- |
| `-o, --output <file>` | Output path. |
| `--stdout` | Write JSON to stdout. |
| `--force` | Overwrite an existing output file. |

## `stacknext mcp`

Start the read-only stdio MCP server.

| Option | Meaning |
| --- | --- |
| `--collector <url>` | Collector URL (defaults to runtime state). |
| `--token <token>` | Bearer token (defaults to runtime state). |
| `--check` | Verify the collector and MCP tool surface in memory, print JSON and exit. |

`--check` exits non-zero when the collector is unreachable or the server surface
is invalid. It is a protocol check, not a model-driven client test.

## `stacknext skill`

| Command | Options | Purpose |
| --- | --- | --- |
| `skill path` | `--json` | Print the bundled skill directory and version. |
| `skill install` | `--client opencode\|codex\|claude-code`, `--dir`, `--force`, `--json` | Copy the skill into a project. |
| `skill uninstall` | `--client opencode\|codex\|claude-code`, `--dir`, `--yes`, `--json` | Preview or remove installed skill directories. |

`skill uninstall` removes the whole `stacknext-debugging` directory and any local
edits inside it. Without `--yes` it only prints the plan.

## `stacknext uninstall`

Print a removal plan unless `--yes` is passed.

| Option | Meaning |
| --- | --- |
| `--yes` | Apply the plan. |
| `--keep-config` | Preserve `stacknext.config.json`. |
| `--remove-data` | Remove `.stacknext` saved data (refused while running). |
| `--json` | Machine-readable report. |

Agent Skill directories are installed separately from the npm packages.
`uninstall` reports any it finds and points at `stacknext skill uninstall`; it
does not delete them.

## `stacknext check`

`stacknext check <baseline-id> <candidate-run-id>` turns two captured runs into
a plain before/after "verify a fix" verdict: `verified`, `failed` or
`inconclusive`, with query-count and latency deltas. It reuses the deterministic
comparison engine and is report-only unless `--fail-on regression|inconclusive|any`
is set. Inconclusive is never reported as a pass.

| Option | Meaning |
| --- | --- |
| `--json` | Machine-readable verdict and comparison. |
| `--no-save` | Do not persist the comparison record. |
| `--fail-on <status>` | Exit 1 when the comparison matches. |
| `--min-samples <n>` | Minimum verified samples per side. |
| `--duration-regression-pct <n>` | Duration regression percent threshold. |
| `--count-regression-min <n>` | Minimum count increase. |

## `stacknext demo`

`stacknext demo` starts a dedicated loopback collector seeded with a bounded,
synthetic sample so the dashboard is populated on first run. The data is
labelled "StackNext demo", fully redacted, and lives only in that ephemeral
collector's memory — it is never written into a live project's `.stacknext`
records. `--port <n>` selects the port (`0` picks a free one); `--quiet`
suppresses startup output.

## `stacknext pin`

`stacknext pin add|remove|list <trace-id>` pins a trace so its records survive
the retention window and capacity eviction. The registry is capped at 50 traces;
pinning is additive metadata on reads and never changes captured fields.

| Subcommand | Meaning |
| --- | --- |
| `add <trace-id>` | Pin a 32-character trace id. |
| `remove <trace-id>` | Unpin a trace id. |
| `list` | Show the pinned count and limit. |

## `stacknext case report`

`stacknext case report <id>` renders a reviewable report of the evidence an
agent read, the conclusion it reached and whether a deterministic verification
supported it. A case is labelled `verified-claim` only when a matching
verification was recorded; a conclusion is never a confirmed root cause.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f0b0f4db0160e464ebbb113c8d04c849514b6a8a59349fc715c1a69023e18416 -->

## Existing Next.js servers

`stacknext dev` checks live JSON lock records before starting Next.js. For
Next.js 15 and 16.0.0, which do not provide those records, Linux discovery
checks the dev worker identity and its open `.next/trace` (or
`.next/dev/trace`) file. This fallback requires readable `/proc` entries and
the default output directory; it is best effort and does not cover other
operating systems or custom output directories.

`stacknext mcp --check` prints `{ ok: false, error }` and exits with code 1
when runtime discovery, token validation or collector verification fails.

## Global


<!-- /coderabbit-ai-generated:v1 -->
```bash
stacknext --version
stacknext --help
```
