# Full developer test prompt

Reusable prompt for testing StackNext end-to-end the way a real developer
would: fresh folder, someone else's real Next.js project, every feature
exercised and judged. Copy the prompt block into an agent session (or run
it by hand), replacing the placeholders.

## Prompt

```text
You are a developer evaluating StackNext for the first time on a real
project. Work in a NEW empty folder. Do not use the StackNext monorepo's
example app.

1. PICK THE CANDIDATE
   Search GitHub for a popular, actively maintained Next.js 15/16 App
   Router + TypeScript starter/example. Prefer: small install size, an
   `app/` router, API routes or server actions, a database or external
   API call, and no mandatory paid service. State your pick and why.
   Clone it depth-1 into the new folder. Note its Next.js version, dev
   script, port, and any existing instrumentation/telemetry providers.

2. INSTALL STACKNEXT AS A USER WOULD
   Install `@stacknext/next` (production dep) and `@stacknext/cli`
   (dev dep) from the local release archives, then run the documented
   `init` flow exactly as written. Record every step that fails,
  confuses, or needs guessing. Note what init preserves vs overwrites.

3. START AND CAPTURE
   Run `stacknext dev`. Visit the home page, one dynamic page, and every
   API route you can reach without credentials, twice each. If the app
   pages need a database you cannot provide, say so and cover what you can.
   Confirm the dashboard (not just served: populated) using
   `stacknext doctor`, `status`, and `coverage`. Warm routes before
   judging latency.

4. EXERCISE EVERY FEATURE (verdict per feature: Works / Partial /
   Broken / Redundant / Useless, with the command or click that proved it)
   - CLI: status, doctor, coverage, diagnose (+ --json), export,
     snapshot save/list/show/export/import/delete, case
     new/add/note/close/list/show/report, verify (trace, route,
     diagnostic predicates), runs/baseline/compare/check, demo, pin.
   - MCP: `stacknext mcp --check`, then call every tool with real data
     from your session and list every prompt. Note any tool you could
     not make useful.
   - Dashboard UI: visit every sidebar view and one detail page of each
     kind (request/trace, database query, error, diagnostic, snapshot,
     case, agent session). Screenshot Overview, one detail page, and a
     mobile-width (390px) Overview. Note console errors, layout breaks,
     horizontal overflow, and anything that looks like a placeholder.
   - Regression: add one Playwright scenario for a page you visited,
     capture a baseline (one worker, repeat each 3x), save it, capture a
     candidate, compare, and run `stacknext check`. Report statuses.
   - Redaction: check exports/snapshots/dashboard for query values,
     tokens, or secrets from your session. Anything leaked is P0.

5. JUDGE LIKE A DEVELOPER
   For each feature write: Works / Redundant / Useless and why. Flag:
   - anything that duplicates another surface with no added value,
   - anything you could not figure out in 5 minutes,
   - anything that needed the docs to rescue it,
   - UI that looks unfinished, generic, or broken at desktop/mobile,
   - onboarding friction (install, init, first request, first finding).
   Rank bugs P0 (data leak, crash, wrong verdict) to P3 (cosmetic).

6. REPORT
   A table: Feature | Verdict | Evidence (command/output/screenshot) |
   Friction or bug. Then: top 5 bugs ranked, top 3 redundant/useless
   features, top 3 fixes you would make first, and whether you would
   adopt StackNext on your next project. Be blunt; "works" without
   evidence does not count.
```

## Running this prompt in this repo

- Candidate search: `gh search repos` plus `gh repo view` to verify the
  Next.js major and App Router layout before cloning.
- Local archives: `pnpm pack:release` produces the ten publishable
  tarballs; install those files (not `workspace:*`) so the test matches a
  real user install. Inter-package dependencies resolve between the
  packed archives.
- The existing consumer smoke (`pnpm test:consumer`) covers the happy
  path on a generated fixture; this prompt covers the messy real-world
  path (existing instrumentation, auth, i18n, databases that need env).
- Keep test-only modifications in the cloned folder labelled as such
  (extra routes, disabled competing instrumentation) and list them in the
  report; never edit the candidate's committed history.
- Stop `stacknext dev` with SIGTERM and remove the folder when done, or
  keep its screenshots/report path in the handover note.
