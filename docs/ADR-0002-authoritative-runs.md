# ADR-0002: Authoritative Run Execution Model

Date: 2026-07-17 · Status: **Accepted** (Phase 5)

## Context

Phase 5 requires queued, immutable authoritative calculation runs. Two infrastructure decisions are unresolved and out of this repo's control:

1. **Queue provider** — Vercel Queues is beta; Upstash QStash needs an account/credentials. The master prompt forbids adding a queue provider without a confirmed deployment choice.
2. **Python hosting** — the V1 optimizer/forecast/validation services have no deployment target yet. Shipping Python code that cannot run anywhere would be a fabricated implementation.

Meanwhile the deterministic TS engine computes a representative day in milliseconds — well inside a single Fluid Compute invocation (300 s cap).

## Decision

1. **Job records now, queue later.** `calculation_runs` + `calculation_run_events` carry the full job lifecycle (queued → running → succeeded/failed/cancelled, idempotency keys, failure codes, event trail). Execution happens in-invocation immediately after the `queued` record is written. The record contract is queue-ready: when a provider is chosen, the only change is *who* moves a run from `queued` to `running` — every consumer (UI, reports, comparisons) reads the same rows.
2. **Authoritative engine = versioned server-side TS engine** (`safaricharge-server-ts`, same core as the browser preview, contract-permitted: "versioned TypeScript and/or Python engines"). Cross-engine parity between preview and server TS is enforced by test; parity against Python re-runs in the Phase 6 validation harness once Python exists.
3. **Python services deferred**, contracts stand (docs/DOMAIN_CONTRACT.md, ADR-0001). The UI's degraded-state machinery (engine metadata `degraded[]`) is in place for when they arrive.
4. **Abuse control is database-backed**, not process-memory: a per-organization daily authoritative-run quota counted from `calculation_runs` — correct across serverless instances because Postgres is the shared store. Edge rate limiting for auth endpoints remains deferred (needs Redis/WAF).
5. **NASA POWER solar resource** is fetched server-side (climatology endpoint) with framework fetch caching and provenance (dataset version + retrieval date) stamped into inputs; failures degrade visibly to the user's manual value.

## Consequences

- No new infrastructure accounts are required to ship Phase 5; nothing is labeled "queued" that secretly isn't recorded as such.
- Long-running Python optimizations will *not* fit the in-invocation model — adopting them is gated on the queue-provider decision (revisit this ADR then).
- A crashed invocation can strand a run in `queued`/`running`; the UI exposes cancel for exactly that case, and a sweeper job is noted for the queue milestone.
