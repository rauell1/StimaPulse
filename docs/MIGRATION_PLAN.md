# Executable Migration Plan (Phases 0–7)

Phase 0 deliverable. Companion documents: [V1_FEATURE_PARITY.md](./V1_FEATURE_PARITY.md), [DATA_MIGRATION_PLAN.md](./DATA_MIGRATION_PLAN.md), [DOMAIN_CONTRACT.md](./DOMAIN_CONTRACT.md), [ADR-0001](./ADR-0001-v1-migration-architecture.md).

Rule: a later phase does not start while a foundational blocker from an earlier phase is open. Each phase ends with a separate commit, the standard check suite (`lint`, `typecheck`, `test`, `build`), and a phase report.

## Phase 0 — Inventory and contracts ✅ (this delivery)

Feature-parity matrix, data-migration matrix, domain-contract proposal, ADR, risk register (below). **Exit criteria met** except items marked Blocked (production row counts; see risk register).

## Phase 1 — Application database and tenancy ✅ (2026-07-17)

Implemented: Drizzle + drizzle-kit; all 12 tables in `src/db/schema.ts` with FKs, check constraints, and 18 indexes (migration `drizzle/0000_init_tenancy_and_runs.sql`); pooled/unpooled split (`src/db/index.ts` vs `drizzle.config.ts`); central `can()` policy with full grant-table tests (`src/lib/authz/`); DB check in `/api/ready`; idempotent seed of 8 regional presets, all flagged `partial` pending tariff source review (risk R4 open).

Verified on Neon branch `phase-1-dev` (`br-restless-boat-awvsjsak`): migration applied, 12 tables + 30 indexes present, seed idempotency proven (2nd run: 0 inserted/8 skipped), check constraints exercised negatively (invalid role, dual-owner tariff, lowercase country all rejected), cascade delete verified. **Production branch not yet migrated** — apply via `npm run db:migrate` at Phase 2 deploy.

## Phase 2 — Product shell ✅ (2026-07-17)

Implemented: Overview / Plan / Projects navigation in `/workspace` (layout with server session check + degraded-DB banner); first-run organization onboarding (server action → org + owner membership + audit event, atomic batch); site creation with `can()` enforcement and friendly duplicate handling; Overview with DB-backed counts and next-best-action (no fake KPIs); 9-step Plan stepper shell that honestly labels what each step will collect (engine attaches in Phase 3); Projects site list with role-aware empty states; loading state; responsive + aria labeling.

Verified: 141 tests pass; build clean; unauthenticated `/workspace{,/plan,/projects}` all 307 → sign-in; action batch semantics (org+membership+audit, site+audit, duplicate-name constraint, cascade delete) exercised directly against the `phase-1-dev` Neon branch; migration + seeds applied to `vercel-dev` (local dev) and the **production** branch (12 tables, 8 presets confirmed by query). Deferred within phase: contextual settings page (nothing to configure yet); signed-in browser walkthrough is manual for Roy — automated auth flows need a staging test credential (Phase 6 browser-test task).

Note: `.env.local` (pulled from Vercel dev env) points at the `vercel-dev` Neon branch, not production — local development is correctly isolated.

## Phase 3 — Deterministic browser preview engine ✅ (2026-07-17)

Implemented: `src/domain/schema.ts` (contract v1.0.0 as zod, SI units, minor-unit money, 0–1 fractions); engine `src/domain/engine/` — sin²-arc solar model with NOCT temperature derating and inverter clipping, EV scheduler (non-flexible sessions stay in their real windows, flexible shift to solar surplus, unfittable energy reported), chronological dispatch with SOC threaded per timestep, reserve floor, split √RTE efficiency, tariff-aware **hold-for-peak** discharge, grid/generator fallback, per-hour conservation accounting (engine throws if residual > 0.1% of throughput); financial KPIs with tested definitions (NPV, IRR by bisection, LCOE over discounted PV energy, payback, escalation + degradation, CO₂ only when a factor is supplied). Zero regional constants in engine code (F12 proves money scales purely with the input tariff). Plan stepper now has real inputs per step and a live SVG preview labeled "Planning preview — non-authoritative" with engine name/version; tariff prices default to 0 and are never invented.

Verified: fixtures F1–F12 all pass with per-output assertions (SOC state-path replay, hold-for-peak, EV window honesty, reserve boundary at 40%, clipping, high-temp derating band, export-off curtailment, NGN currency flow-through); determinism asserted per fixture; hand-calculated NPV/IRR/LCOE checks; 229 tests total; build clean.

Honest gaps: solar uses a synthetic irradiance arc (NASA POWER data re-attaches in Phase 5); numeric V1-output comparisons run in the Phase 6 pvlib/validation harness — Phase 3 records behavioral corrections vs V1, not number-for-number parity. Load shapes are labeled templates.

## Phase 4 — Saved projects and scenarios ✅ (2026-07-17)

Implemented: scenario save from Plan (server re-validates the client draft with `planDraftSchema`, recomputes the preview server-side, and persists scenario + append-only assumption set + immutable `calculation_runs` row (authority `preview`, exact inputs/outputs/engine versions) + audit event in one atomic batch); saving an existing scenario writes the next assumption version and repoints the head — nothing edited in place; duplicate (new scenario at v1 from the source's latest draft, audited); soft delete (admin/owner only, audited, runs retained); scenario detail page with stored-run KPIs, warnings, authority badge, and reproducibility note; side-by-side compare page rendered strictly from persisted runs; cursor pagination (base64url `(createdAt, id)`, malformed cursors → first page) on the Projects scenario list; Plan `?scenario=` loads the latest draft for revision.

Verified: 232 unit tests + pagination round-trip/corruption tests; **two-org isolation integration test run live against the `phase-1-dev` Neon branch** (own-org reads resolve, cross-org reads return nothing in both directions, listings fenced) — the test is env-gated on `TEST_DATABASE_URL` and skips in CI without secrets; build clean with the new `/workspace/projects/[scenarioId]` and `/compare` routes.

Notes: comparison is two scenarios' latest succeeded runs (n-way and per-version comparison deferred); RLS as a second enforcement layer remains planned once the query path is final; signed-in browser walkthrough remains a manual check for Roy.

## Phase 5 — Authoritative calculations ✅ (2026-07-17, scoped per ADR-0002)

Implemented: full job-record lifecycle for authoritative runs — queued row written before any work, `calculation_run_events` trail (queued → running → succeeded/failed/cancelled), sha256 idempotency key over (scenario, assumption set, engine, versions) so identical requests resolve to the existing succeeded run; execution in-invocation via the versioned server TS engine (`safaricharge-server-ts` v1.0.0, authority `authoritative`); database-backed per-org quota (50 authoritative runs/day, correct across serverless instances); run-history UI on the scenario page with status badges, request button, and cancel for stuck queued/running rows; client-safe failure messages with codes; audit events for request and cancel. NASA POWER climatology ported server-side (annual + monthly kWh/m²/day, week-long fetch cache, fill-value rejection) with a Plan site-step lookup that degrades visibly and never overwrites the manual value on failure — **verified against the live API** (Nairobi: 5.82 kWh/m²/day).

Verified: cross-engine parity suite — preview vs server engine identical on all 12 fixtures with only metadata stamps differing; NASA parser tests incl. fill values and partial months; UTC quota-window tests; 250 tests total; build clean.

Deferred per ADR-0002 (documented, not fabricated): distributed queue provider (job contract is queue-ready; only the queued→running mover changes), Python optimizer/forecast/validation services (no hosting decision; parity suite will gate their acceptance), edge rate limiting for auth endpoints (needs Redis/WAF), stuck-run sweeper (manual cancel covers it until the queue lands).

## Phase 6 — Reports and V1 parity closure ✅ (2026-07-17, scoped per ADR-0003)

Implemented: engineering report at `/workspace/projects/[scenarioId]/report/[runId]` rendered entirely from the persisted run (org-fenced; all required sections: org/site/scenario, executive summary, full input assumptions with sources and versions, regional-data versions, 24-hour energy results with conservation residual, battery behavior, engineering + financial KPIs, resilience, EV coverage, warnings/limitations, engine + data versions, timestamp, validation statement); preview runs carry a prominent non-authoritative banner; print stylesheet for PDF via browser. `GET /api/runs/[runId]/export` streams the complete reproducibility record as JSON (`report.generate` permission, audited, org-fenced, verified 401 unauthenticated). Report reproducibility holds by construction: the document is a pure function of the immutable run row.

Closed: V1 parity matrix — all 29 capability rows dispositioned in V1_FEATURE_PARITY.md (ported/replaced/superseded/deferred/dropped, each with a reason; none unexplained). docs/VALIDATION.md added: 13 verified engine properties with evidence, external checks (live NASA POWER; engine benchmark 0.083 ms/run ≈ 12k runs/s), and an explicit not-yet-validated list (pvlib/SAM numerics, V1 number parity, measured profiles, sub-hourly, load tests).

Deferred per ADR-0003: stored report artifacts in `generated_reports` + signed URLs + background generation (needs object-storage provisioning); pvlib harness (needs Python milestone); k6 load tests (needs staging).

## Phase 7 — Data migration machinery ✅ / production cutover ⛔ blocked (2026-07-17)

Implemented: `v1_identity_map` table (migration 0001, applied to phase-1-dev, vercel-dev, and production branches); read-only snapshot exporter (`scripts/migration/export-snapshot.ts`, SELECTs only, requires explicit `V1_SUPABASE_DB_URL`); snapshot interchange schema with validation; pure transform with exception reporting (orphans, unlinked runs, duplicate-name suffixing, defaulted country/location — 9 unit tests); idempotent importer (`import.ts`: V1 ids preserved, deterministic UUIDs for synthesized rows, ON CONFLICT DO NOTHING, `--dry-run`, reconciliation report always written); imported runs labeled `illustrative`/`safaricharge-v1-import` (V1 stored summaries — never reproducible); in-app claim flow (verified-email-to-verified-email only, first-run only, atomic membership+status+audit batch, `V1ClaimCard` in onboarding); docs/CUTOVER_RUNBOOK.md with decision gate and rollback.

Rehearsed twice on the `phase-1-dev` Neon branch with a synthetic V1-shaped snapshot: rehearsal 1 imported 2 orgs / 2 identities / 2 sites / 3 scenarios / 3 assumption sets / 1 run with a correct 5-item exception report; rehearsal 2 re-ran with **zero inserts** (idempotency proven); SQL rehearsal verified quarantine (zero members pre-claim), the claim path (2 scenarios visible post-claim), and that the unverified user stays unclaimable; rehearsal data removed by cascade.

**Resolved 2026-07-17 — cutover is a no-op.** With working credentials (session pooler; the direct `db.*` host is IPv6-only), the live read-only inventory found **no migratable user data in V1 production**: one user (Roy, verified), zero saved scenarios, zero organizations, zero sizing projects; one unlinked test simulation run (correctly excluded by the transform with an exception record). The real snapshot was exported and rehearsed on the `phase-1-dev` branch: dry-run and import behaved exactly as designed (1 org + 1 identity row, 1 exception, zero-insert idempotent rerun), then rehearsal rows were removed. **Decision: no production import** — importing would create one empty claimable workspace for the sole user, who already uses V2 directly. V1 catalog/reference tables (433 rows) were archived read-only for the future component-catalog milestone. V1 remains untouched and can be retired at Roy's discretion; the machinery stays in the repo should a V1 instance with real data ever surface.

## Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | V1 jsonb snapshot shapes drifted across versions → scenario normalization breaks | High | Medium | Exception report + `raw_v1` preservation; per-shape parsers with fixtures |
| R2 | Identity claiming stalls (users don't return) | Medium | Medium | Long claim window (180 d), email campaign, quarantined data purge policy |
| R3 | Engine ports change results vs V1 (because V1 had bugs) | Certain (intended) | Medium | Parity matrix records *agreed* differences with rationale, not silent drift |
| R4 | Regional preset data quality (8 countries' tariffs) | High | High | Provenance + `lastReviewed` + staleness warnings; launch with `completeness: 'partial'` flags; Kenya first-class |
| R5 | Python service hosting undecided | Medium | Medium | Deterministic TS fallback keeps product functional; ADR due Phase 5 start |
| R6 | Queue/storage provider undecided | Medium | Low | Interfaces stable; ADRs due at phase starts |
| R7 | `@neondatabase/auth` is 0.4.2-**beta** | Medium | Medium | Pin + re-verify cookie flags on upgrade; session tests |
| R8 | Solo-maintainer bandwidth vs 7 phases | High | High | Phases are independently shippable; no phase starts on an open blocker |

## Assumptions (explicit)

1. Neon project + Auth already provisioned (`.env.local` carries DATABASE_URL/UNPOOLED) — assumed usable for Phase 1 dev branches.
2. V1 production data lives in the linked Supabase project referenced by `supabase/.temp/linked-project.json`; access will be granted read-only for Phase 7 prep.
3. The V1 `organizations`/`org_members` tables may be empty in production (feature landed late); migration handles both cases.
4. Vercel remains the deployment target.
5. No billing/subscription feature is required for V2 launch.

## Current blockers

| Blocker | Blocks | Owner |
|---|---|---|
| Production Supabase read access | Phase 7 prep (inventory row counts) | Roy |
| Tariff source review for 8 presets | Phase 1 seed quality (can ship flagged `partial`) | Roy + data task |
| Python hosting decision | Phase 5 | Roy (ADR proposal will be drafted) |
