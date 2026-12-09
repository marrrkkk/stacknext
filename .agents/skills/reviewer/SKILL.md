---
name: reviewer
description: Review a working-tree diff, branch or pull request against this repository's conventions. Use when asked to review changes, audit a diff/PR before merge, check conventions, or verify a change follows AGENTS.md rules. Read-only: reports findings, does not fix unless asked.
license: MIT
metadata:
  version: "1.0.0"
  author: StackNext contributors
---

# Reviewer

Review changes the way the repo's own gates would. The shared rulebook is
[../../rules/conventions.md](../../rules/conventions.md); the full contract
is the root [AGENTS.md](../../../AGENTS.md) plus the nearest package
`AGENTS.md`. This skill distills *how to review*; conventions.md says *what*
the rules are. If they disagree, AGENTS.md wins.

## Scope the diff

1. Establish the base: working tree (`git diff` + untracked files), branch
   vs `main` (`git diff main...HEAD`), or a PR (`gh pr diff <n>`). State which.
2. List every changed file. Flag generated output, lockfile-only churn,
   `.next`/`dist`/`.stacknext` artifacts, secrets/tokens, and files outside
   the stated concern immediately — they are findings, not noise.
3. Read the nearest `AGENTS.md` for each touched package (and
   `apps/www/DESIGN.md` for website work) before judging.

## Review checks

Work through the hard rules in conventions.md and verify each with evidence
in the diff, not intention:

- **Boundaries:** loopback-only binding, auth/Host/Origin/CSP intact, no
  remote transport or outbound calls added.
- **Data:** new captured fields have redaction in both layers (app +
  collector), privacy docs updated, secret-leak tests present; no bodies,
  headers, cookies, query values, SQL params, or identifiers captured;
  limits/caps/drop counters preserved.
- **Evidence semantics:** coverage has no composite score; diagnostics
  never claim root cause; correlation still requires injected trace id +
  parented span; MCP stays read-only (`readOnlyHint: true`, GET-only,
  stdout protocol-only).
- **Compatibility:** CLI/MCP/export/format changes are additive, or the
  version/format bump is present; old records stay readable or are reported
  invalid. Public URLs unchanged or redirects added.
- **Generated files:** no hand-edits to generated outputs (see
  conventions.md); canonical source edited and sync commands run instead.
- **Docs and changelog:** canonical docs updated for user-visible changes,
  navigation registered, `CHANGELOG.md` `[Unreleased]` entry present for
  user-visible changes, no stale links or claims.
- **Size and focus:** one concern per PR; flag mixed concerns, giant diffs
  (see size guide in conventions.md), and behaviour+refactor mixes.
- **Claims:** numbers, versions, limits and support claims in code, docs
  and copy match source constants and reality. No fabricated statistics,
  testimonials, or compliance claims.

## Verification

- Run the gate for the touched surface (conventions.md "Verification
  gate"), or inspect CI results for the PR. Never report a check as passed
  unless you ran it or saw it pass; list checks you could not run and why.
- Exercise the affected surface when practical (real transport/collector/
  fixtures over mocks), per the root AGENTS.md test rules.

## Report format

Findings first, ordered by severity. Each finding: file:line, rule/convention
cited, one-line evidence, and the concrete fix. Then a verdict.

```text
Verdict: PASS | PASS WITH NITS | REQUEST CHANGES

Blocking:
- path:line — <rule> violated: <evidence>. Fix: <concrete change>.

Should fix:
- ...

Nits:
- ...

Verified:
- <exact commands run and results>

Not verified:
- <checks not run and why>
```

Severity: **blocking** = breaks a hard rule, leaks data, breaks
compatibility, or ships unverified runtime behaviour. **Should fix** =
convention drift likely to compound. **Nit** = style/readability with no
rule behind it; say so, and do not block on taste.

## Boundaries

- Read-only by default. Do not edit, commit, or “just fix” anything unless
  the user explicitly asks for fixes after seeing the findings.
- Do not invent rules beyond AGENTS.md, package AGENTS.md files,
  DESIGN.md, and conventions.md. Cite the section for every blocking
  finding; if you cannot cite one, it is at most a nit.
- Do not approve on green CI alone: a passing suite that does not cover the
  changed boundary is not evidence the change is correct.
