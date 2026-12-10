---
title: Configuration
description: The stacknext.config.json schema, defaults, validation and loading helpers.
---

# Configuration

`stacknext.config.json` lives at the root of the Next.js application.
`@stacknext/core/config-file` loads and validates it; `@stacknext/core` exports
the Zod schema and inferred types.

## Loading

```ts
import {
  CONFIG_FILE_NAME,
  configPath,
  loadConfig,
  readConfigFile,
} from '@stacknext/core/config-file'

const path = configPath(process.cwd()) // <project>/stacknext.config.json
const config = await loadConfig(process.cwd())
```

- A missing file loads the defaults.
- Invalid JSON or an invalid field throws `StackNextConfigError` with `issues`.
- The schema is strict at every level: unknown keys are rejected.

`CONFIG_FILE_NAME` is `stacknext.config.json`.

## Defaults

`parseStackNextConfig({})` produces:

```json
{
  "dashboard": { "port": 4400 },
  "collector": { "maxSpans": 5000, "retentionMs": 600000 },
  "instrumentation": {
    "verbose": false,
    "captureFetch": true,
    "captureErrors": true
  },
  "privacy": {
    "captureHeaders": false,
    "captureRequestBodies": false,
    "captureSqlParameters": false,
    "redactSensitiveData": true
  },
  "database": { "drizzle": false, "prisma": false },
  "diagnostics": {
    "enabled": true,
    "repeatedQueryMin": 5,
    "slowSpans": {
      "databaseMs": 250,
      "httpMs": 500,
      "customMs": 300,
      "frameworkMs": 500,
      "otherMs": 500
    },
    "repeatedHttpMin": 3,
    "errorGrouping": true,
    "errorGroupMin": 2,
    "maxFindings": 100,
    "sourceHints": false
  },
  "slowRequestMs": 500,
  "snapshots": {
    "autoOnExit": true,
    "autoOnError": true,
    "autoKeep": 10,
    "maxBytes": 67108864
  },
  "agents": { "audit": true }
}
```

## Fields

| Field | Type / range | Meaning |
| --- | --- | --- |
| `projectName` | string, 1–200, optional | Name shown in the dashboard and records. |
| `dashboard.port` | integer, 1024–65535, default 4400 | Preferred loopback port. StackNext tries the next 25 ports if busy. |
| `collector.maxSpans` | integer, 100–100000, default 5000 | In-memory span capacity. Error and query buffers derive from it. |
| `collector.retentionMs` | integer, 30000–86400000, default 600000 | How long received telemetry stays in memory. |
| `instrumentation.verbose` | boolean, default false | Requests the documented `NEXT_OTEL_VERBOSE=1` span set. |
| `instrumentation.captureFetch` | boolean, default true | Captures Next.js `AppRender.fetch` spans. |
| `instrumentation.captureErrors` | boolean, default true | Enables the Next.js error hook. |
| `privacy.captureHeaders` | must be `false` | Header capture is not implemented. |
| `privacy.captureRequestBodies` | must be `false` | Body capture is not implemented. |
| `privacy.captureSqlParameters` | must be `false` | SQL bind capture is not implemented. |
| `privacy.redactSensitiveData` | must be `true` | Redaction cannot be disabled. |
| `database.drizzle` / `database.prisma` | boolean, default false | Setup intent for `init`/`doctor`; adapters still require registration. |
| `diagnostics.enabled` | boolean, default true | Enables the deterministic report. |
| `diagnostics.repeatedQueryMin` | integer, 2–100, default 5 | Repeated SQL shapes per trace for `n-plus-one-queries`. |
| `diagnostics.slowSpans.*` | integer, 1–600000 ms | Per-category slow-span thresholds. |
| `diagnostics.repeatedHttpMin` | integer, 2–100, default 3 | Repeated normalized endpoints per trace for `repeated-external-http`. |
| `diagnostics.errorGrouping` | boolean, default true | Enables fingerprint grouping. |
| `diagnostics.errorGroupMin` | integer, 2–100, default 2 | Occurrences before an error group is labeled repeated. |
| `diagnostics.maxFindings` | integer, 10–1000, default 100 | Hard cap per report. |
| `diagnostics.sourceHints` | boolean, default false | Opt-in derivation of a redacted project-relative `file:line` from already-captured error stacks. Off by default; absolute paths and machine identifiers fail closed. Adds no new captured field. |
| `diagnostics.autoPin` | boolean, default false | Opt-in: pin the traces behind error, slow-request and N+1 findings so they survive the retention window. Bounded by the store pin cap. |
| `slowRequestMs` | integer, 1–600000, default 500 | Slow-request threshold used by CLI, dashboard and MCP. |
| `snapshots.autoOnExit` | boolean, default true | Save a snapshot on graceful `stacknext dev` exit. |
| `snapshots.autoOnError` | boolean, default true | Save a snapshot on the first error, with a 60-second cooldown. |
| `snapshots.autoKeep` | integer, 1–100, default 10 | Automatic exit/error snapshots to keep. Manual/imported are never rotated. |
| `snapshots.maxBytes` | integer, 1 MiB–256 MiB, default 64 MiB | Per-snapshot cap. Oversized saves fail instead of truncating. |
| `agents.audit` | boolean, default true | Enables the bounded, local-only audit of MCP agent reads. Set to `false` to record nothing; the read API then reports `enabled: false`. |

## Validation behavior

- Invalid privacy values throw, even if they are merely set to `true` and never
  used.
- `stacknext init` writes a smaller file; missing fields are filled with
  defaults when loaded.
- `stacknext doctor` reports invalid configuration with the Zod issue paths.
- The collector exports its resolved configuration through `/api/health` and
  snapshots record it with the sample.

## Related

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:348259e466fbc63f4d33e03c868398187bcd79370317321a30a260c922c3d47a -->

- [Snapshots](snapshots.md)
- [Transport](transport.md)
- CLI configuration: locate the installed `@stacknext/cli` package and read
  its `docs/configuration.md`, or see the
  [repository guide](https://github.com/marrrkkk/stacknext/blob/main/packages/cli/docs/configuration.md)
  (which may describe a newer version).

<!-- /coderabbit-ai-generated:v1 -->
