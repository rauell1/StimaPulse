# ADR-0001: V1 → V2 Migration Architecture

Date: 2026-07-17 · Status: **Accepted** (Phase 0)

## Context

SafariCharge V1 (Next.js + Supabase + NextAuth, ~295 TS files, Python services, 22 DB tables) carries validated engineering behavior but heavy coupling: KES/KPLC constants inside engines, user-owned (not org-owned) data, snapshot-style jsonb persistence, and a monolithic control-panel UX. Two Arena prototypes exist: **Option A** (service isolation, dispatch API, deterministic fallback, Tauri shell) and **Option B** (planner workflow, live simulation hook, scenario compare, explicit SOC threading).

## Decision

1. **Reference roles**: V1 is the engineering source of truth (behavior + datasets + tests); Option B leads UX/workflow (planner → scenarios → compare); Option A contributes service boundaries (isolated Python services with health checks, dispatch-style API, deterministic fallback). Neither prototype's code is copied wholesale — both are single-tenant, Kenya/KES-hardcoded (verified in their Drizzle schemas: `tariffKesPerKwh`, county-based locations), and unauthorized.
2. **Stack**: keep V2's stack (Next 16 / React 19 / strict TS / Tailwind 4 / Neon Auth). Add **Drizzle ORM + drizzle-kit** against Neon Postgres (pooled URL for app, unpooled for migrations) — matches both prototypes' patterns, TypeScript-native, already the recommendation in DATABASE_DESIGN.md.
3. **Tenancy first**: organizations/membership/sites/scenarios/assumption-sets/calculation-runs land before any calculation feature, so no feature is ever built on user-owned rows that later need re-parenting (V1's core structural mistake).
4. **One domain contract** (docs/DOMAIN_CONTRACT.md) shared by browser preview and server engines; regional data as versioned records; engines banned from regional constants.
5. **Two calculation modes**: deterministic TS browser preview (labeled) + queued immutable authoritative runs; Python services optional with visible degraded states (Option A's fallback pattern).
6. **Rust/Go deferred**; AI deferred until post-parity, explain-only.
7. **Data migration is Phase 7**, identity by verified-email claiming (no hash transfer), rehearsed on Neon staging branches (docs/DATA_MIGRATION_PLAN.md).

## Consequences

- V1 stays untouched and operational throughout; parity is proven by fixtures, not by resemblance.
- V2 accepts slower initial feature visibility (schema + contract before UI) in exchange for not rebuilding tenancy twice.
- Every engine port requires stripping regional constants — ports are rewrites-with-reference, not copies; the 12 KES/KPLC-coupled V1 files are the checklist.
- Drizzle adoption is revisited only if a documented technical evaluation shows a better fit (per master prompt).
