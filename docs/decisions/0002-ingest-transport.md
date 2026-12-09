# ADR 0002: Keep HTTP POST ingest; no streaming transport

- Status: Accepted
- Date: 2026-12-09
- Owners: StackNext maintainers

## Context

A performance review asked whether ingest could be made dramatically
faster (a "100×" goal was proposed) by changing the transport between the
app process and the collector. The current contract
([boundaries](../architecture/boundaries.md)) is:

- `POST /__stacknext/v1/ingest` over loopback HTTP, bearer-token
  authenticated, Host/Origin/`Sec-Fetch-Site` checked;
- every envelope Zod-validated, body- and count-capped, redacted twice
  (app side and collector side) before storage;
- the app-side transport batches on a timer with a bounded queue, so
  request handling never blocks on network I/O.

Measured cost breakdown for benchmark-shaped ingest (40 batches × ~103
spans, sequential fetch, loopback, this machine):

| Component | ms |
| --- | --- |
| Client-side `JSON.stringify` of all batches | ~13 |
| Loopback RTT floor (40 empty-envelope POSTs) | ~250 |
| Full ingest POSTs | ~311–340 |
| Direct `TelemetryStore.ingest` (no HTTP/Zod) | ~44 |

Endpoint responses have the same shape: repeated `/api/export` at one
revision costs ~17 ms/request, dominated by multi-megabyte loopback
transfer and client parsing, not server computation (the serialized body
is cached per revision).

By contrast, the algorithmic changes made in the same review produced
workload-specific multiples at maximum configured scale (50,000 spans,
1,000 untraced errors, adversarial route mismatch): error-correlation
resolve ~1,300× warm / ~19× cold end-to-end (index build dominates the
cold number), mass-expiry prune ~7×, capacity churn ~6.5×. Those are
properties of the algorithms, not of the transport.

## Decision

Keep the HTTP POST ingest contract unchanged. Do not introduce a
streaming, persistent-socket, or binary ingest transport.

Concretely, this rejects for now:

- a long-lived duplex channel (WebSocket/SSE-upgrade/raw TCP) for ingest;
- binary framing (e.g. protobuf) replacing the JSON envelope;
- skipping or amortizing per-request authentication/validation across a
  stream.

## Rationale

1. **The measured ceiling is the transport floor, not the server.**
   Empty-envelope POSTs already cost ~250 ms of the ~340 ms full-ingest
   total on loopback. Even deleting all server work caps end-to-end
   ingest speedup at ~1.35×. A streaming transport could recover part of
   that floor but cannot reach an order-of-magnitude end-to-end gain
   without also changing client batching behavior, which is already
   timer-batched.
2. **The security contract is per-request.** Bearer auth, loopback/host
   checks, body caps and Zod validation are the privacy boundary
   ([boundaries](../architecture/boundaries.md)). A stream would need a
   new authentication lifetime, replay/backpressure design, and
   partially-valid-message semantics — a new trust surface for a
   single-user local tool.
3. **Failure semantics get worse, not better.** Today a failed POST is
   dropped and counted by the bounded transport queue; the app never
   blocks. A persistent channel adds reconnect state to the app process
   (the thing instrumentation must never burden) for a local-only tool.
4. **The expensive parts were algorithmic and are fixed.** The remaining
   server costs (validation, two-layer redaction, normalization) are
   the contract itself, already fast-pathed where behavior-preserving
   and pinned by oracle property tests.

## Consequences

- Seeking further ingest speedups goes through server-side algorithmic
  work and cache residency (per-revision index/body caches), not
  transport replacement.
- Benchmarks must report the transport floor alongside server timings
  so future speedups are claimed against the right denominator.
- Revisit this decision if any of these change: ingest moves off
  loopback (multi-host collectors), envelope sizes grow by orders of
  magnitude, or measured loopback RTT stops dominating server time in
  `scripts/benchmark-diagnostics.mjs` breakdowns. A successor ADR would
  need to specify stream authentication lifetime, per-message validation
  and caps, backpressure/drop accounting, and failure semantics before
  implementation.

## Evidence

- `scripts/benchmark-diagnostics.mjs` end-to-end numbers before/after
  the algorithmic work (6,283 → 7,785 spans/s sequential-fetch bound).
- [Remaining-work inventory](../architecture/remaining-work.md) —
  measured bounds and workload-specific factors.
- Property suites pinning behavior preservation:
  `packages/core/test/redact-properties.test.ts`,
  `packages/core/test/store-properties.test.ts`.
