# ADR-0002: Authoritative Run Execution Model

Date: 2026-07-17 · Status: **Accepted** (Phase 5)

## Context

Phase 5 requires queued, immutable authoritative calculation runs. QStash is now the selected production delivery provider; local and test environments retain an explicit inline mode.

1. **Queue provider** — Upstash QStash provides signed HTTP delivery, retries, deduplication, timeouts, and flow control for the existing job-record contract.
2. **Python hosting** — the V1 optimizer/forecast/validation services have no deployment target yet. Shipping Python code that cannot run anywhere would be a fabricated implementation.

Meanwhile the deterministic TS engine computes a representative day in milliseconds — well inside a single Fluid Compute invocation (300 s cap).

## Decision

1. **Persist then dispatch.** `calculation_runs` + `calculation_run_events` carry the lifecycle. Production writes `queued` before publishing a deduplicated QStash message. A signed, idempotent worker moves the run through `running` to a terminal state. Inline mode exists only for local development and tests.
2. **Authoritative engine = versioned server-side TS engine** (`safaricharge-server-ts`, same core as the browser preview, contract-permitted: "versioned TypeScript and/or Python engines"). Cross-engine parity between preview and server TS is enforced by test; parity against Python re-runs in the Phase 6 validation harness once Python exists.
3. **Python services deferred**, contracts stand (docs/DOMAIN_CONTRACT.md, ADR-0001). The UI's degraded-state machinery (engine metadata `degraded[]`) is in place for when they arrive.
4. **Abuse control is shared**: a database-backed per-organization run quota plus Upstash Redis sliding windows for public and expensive API entry points.
5. **NASA POWER solar resource** is fetched server-side (climatology endpoint) with framework fetch caching and provenance (dataset version + retrieval date) stamped into inputs; failures degrade visibly to the user's manual value.

## Consequences

- Production requires QStash credentials; local/test execution remains credential-free.
- Long-running Python optimization can adopt the same signed worker contract once parity tests accept a new engine.
- QStash retries failed deliveries; worker idempotency prevents duplicate terminal writes.
