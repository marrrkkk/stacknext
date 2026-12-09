---
title: Findings
description: Diagnostic report, finding, evidence and filter shapes, including bounds and determinism.
---

# Findings

## Report

`generateDiagnosticReport()` returns `DiagnosticReport`:

| Field | Meaning |
| --- | --- |
| `format` / `version` | `stacknext-diagnostics` / `1`. |
| `engineVersion` | Diagnostics package version. |
| `ruleSetVersion` | Rules contract version (`2`). |
| `generatedAt` | Computation time. |
| `projectName`, `collectorVersion` | Source context. |
| `sample` | Requests, request traces, spans, errors, database queries, missing parents, excluded control-flow errors and the event window. |
| `counts` | Total, severity, category and status counts. |
| `findings` | Bounded finding array. |
| `notes` | Sample-specific caveats. |
| `limitations` | Engine-level limits. |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5887425eb7c9a43245e26845f65dc19ead389e09ea90c9f1599e7af4699b512c -->

`parseStackNextConfig` defaults `diagnostics.maxFindings` to 100 and rejects
values outside 10–1,000. `generateDiagnosticReport` uses the supplied value
without validating or capping it. A capped report is not a complete inventory.

<!-- /coderabbit-ai-generated:v1 -->

## Finding

Each `DiagnosticFinding` includes:

- `id` — deterministic `diag-...` reference for the current sample;
- `ruleId`, `category`, `severity`, `status`;
- `title`, `summary`, `detail`;
- `route`, `method`, `firstSeen`, `lastSeen`;
- `fingerprint`;
- `affectedTraceCount`, `traceIds`;
- `evidence`;
- `verification[]` and `limitations[]`;
- `action` — an additive, deterministic next-look pointer derived only from
  already-sanitized fields (route, method, representative trace, redacted SQL
  fingerprint, count and measured total) plus a stable `suggestedView` label. It
  implies no causality.

Ids are deterministic references, not credentials. A finding can disappear when
the underlying evidence ages out of the retention window.

## Brief

The report and overview carry an additive `brief`: findings deduplicated by
rule, fingerprint and route, then ranked by severity, evidence status and
recency. Each row includes its rank, a short reason and the finding's `action`.
There is no composite score, and ranking never upgrades `possible` or
`insufficient-evidence` to a confirmed conclusion. The CLI, dashboard overview
and MCP brief all read this same aggregation.

## Evidence

Evidence is bounded and re-sanitized before it is returned. Fields may include:

- `measurements` — labels, values and units;
- `spans` — name, ids, duration, self duration, category, Next.js phase;
- `contributors` — self-time labels and phases;
- `traces` — trace id, occurrence count, duration and dominant contributor;
- `queries` — database system, operation, nullable duration, redacted SQL
  preview. Query identity is `sqlFingerprint`: since diagnostics format v2 it
  is a bounded hash of the normalized SQL shape (the same construction the
  dashboard uses for query-shape ids), never the shape text itself. The
  bounded display text is `sqlPreview` (at most 500 characters);
- `errors` — name, message, ids, route/render context and timestamp.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e80d88b864f4308ac871adb9b30807e2b34389a656aed3ed4915afa83596c76b -->

Request bodies, headers, cookies, URL query values and SQL bind parameters
are not captured directly. Application error messages may include body values
that appear in diagnostic evidence despite text redaction. Review reports for
sensitive information before sharing them.

<!-- /coderabbit-ai-generated:v1 -->

## List and filters

```ts
listDiagnosticFindings(report, {
  category: 'performance',
  severity: 'warning',
  status: 'observed',
  ruleId: 'slow-request',
  route: '/api/orders',
  traceId: '...',
  since: Date.now() - 60_000,
  until: Date.now(),
  q: 'orders',
  limit: 50,
  offset: 0,
})
```

- `limit` is clamped to 1–200, default 50.
- `route` is a case-insensitive substring match.
- `q` searches title, summary, detail, fingerprint, route and rule id.
- `since`/`until` are epoch milliseconds.

The response includes `items`, `total`, `limit`, `offset`, `counts`, `sample`,
`notes`, `limitations`, `engineVersion` and `ruleSetVersion`. `total` counts all
matching findings; `items` is the current page.

## Detail

`getDiagnosticDetail(report, id, snapshot)` returns
`{ finding, trace }` or `null`. The trace is a bounded context: span count,
errors, queries and missing parents. Use the collector trace API for the full
tree when it is truncated.

`diagnosticOverview(report, topLimit = 5)` returns counts, sample metadata and
the top findings for dashboards and MCP summaries.

## Status semantics

| Status | Meaning |
| --- | --- |
| `observed` | A measurement or status was directly established. |
| `possible` | The pattern is consistent with a problem but not proven. |
| `insufficient-evidence` | The sample cannot support a conclusion. |

`possible` and `observed` never mean "confirmed root cause". See the repository
`apps/docs/limitations.mdx` for the full boundary.
