#!/usr/bin/env bash
# Smoke-test the full "verify a fix" loop against the example app:
#   capture baseline (N+1) -> save baseline -> capture candidate (deduped) -> check
#
# Preconditions:
#   - `pnpm build` has been run (dashboard assets exist).
#   - Run this from apps/example with a free collector (no stacknext dev running).
#   - The example app dev script is started by `stacknext capture` via Playwright.
#
# The candidate capture sets STACKNEXT_EXAMPLE_N_PLUS_ONE_FIXED=1 so the same
# /api/n-plus-one route de-duplicates its ids. The scenario id stays
# `example.n-plus-one` across both runs, so the comparison is a true before/after.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CLI="$ROOT/packages/cli/dist/bin.js"
EXAMPLE="$ROOT/apps/example"
WORK="$(mktemp -d)"
DEV_PID=""
cleanup() {
  if [[ -n "$DEV_PID" ]]; then
    kill "$DEV_PID" 2>/dev/null || true
    wait "$DEV_PID" 2>/dev/null || true
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT

if [[ ! -f "$CLI" ]]; then
  echo "Build first: pnpm build" >&2
  exit 1
fi

echo "== Warm routes (before) =="
# A running stacknext dev is required for the warm-up and capture attach flow.
# Start one on a dedicated port via the CLI from the example app directory.
cd "$EXAMPLE"
node "$CLI" dev --port 4400 >"$WORK/dev.log" 2>&1 &
DEV_PID=$!

for _ in $(seq 1 60); do
  if curl -sf http://127.0.0.1:4402/api/n-plus-one >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -sf http://127.0.0.1:4402/ >/dev/null
curl -sf http://127.0.0.1:4402/projects/1 >/dev/null
for _ in $(seq 1 3); do curl -sf http://127.0.0.1:4402/api/n-plus-one >/dev/null; done

echo "== Capture baseline (N+1, 8 queries) =="
node "$CLI" capture --name "n-plus-one before" --attach -- \
  pnpm exec playwright test --workers=1 --repeat-each=3 \
  --grep "serves the N+1 query demo route" | tee "$WORK/before.txt"
BEFORE_RUN="$(grep -oE 'run-[0-9a-f]{16}' "$WORK/before.txt" | head -1 || true)"
if [[ -z "$BEFORE_RUN" ]]; then echo "No baseline run id captured" >&2; exit 1; fi

echo "== Save baseline =="
node "$CLI" baseline save "$BEFORE_RUN" --name "n-plus-one before" | tee "$WORK/baseline.txt"
BASELINE="$(grep -oE 'base-[0-9a-f]{16}' "$WORK/baseline.txt" | head -1 || true)"
if [[ -z "$BASELINE" ]]; then echo "No baseline id saved" >&2; exit 1; fi

echo "== Capture candidate (deduped, 3 queries) =="
STACKNEXT_EXAMPLE_N_PLUS_ONE_FIXED=1 node "$CLI" capture --name "n-plus-one after" --attach -- \
  pnpm exec playwright test --workers=1 --repeat-each=3 \
  --grep "serves the N+1 query demo route" | tee "$WORK/after.txt"
AFTER_RUN="$(grep -oE 'run-[0-9a-f]{16}' "$WORK/after.txt" | head -1 || true)"
if [[ -z "$AFTER_RUN" ]]; then echo "No candidate run id captured" >&2; exit 1; fi

echo "== Check verdict =="
node "$CLI" check "$BASELINE" "$AFTER_RUN"
echo "verify-fix loop complete (report-only; add --fail-on regression to gate CI)"
