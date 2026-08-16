# Codex Handoff — SafariCharge v2

You are Codex, working on **SafariCharge v2** (`safaricharge-v2`, repo
`github.com/rauell1/safaricharge-v2`), a Next.js energy-monitoring and
solar-sizing platform deployed at `energymonitoringdashboard.vercel.app`.

This document is the complete context for the work done across many agent
sessions. Read it fully before touching anything. The last section is the
current problem we are trying to avoid repeating.

---

## 1. Stack and conventions (know these cold)

- **Next.js 16.2.11 (Turbopack), React 19, TypeScript 5.** App Router, server
  components by default; `"use client"` only for interactive components.
- **Drizzle ORM 0.45 + Neon Postgres** (`src/db/schema.ts`, `src/db/index.ts`).
  Migrations are SQL files in `/drizzle` numbered `0000` to `0011`
  (`0011_aspiring_alice.sql` is the latest and creates the whole decision
  platform). Apply schema changes with `npm run db:generate` then
  `npm run db:migrate` **against the target database** — see section 6.
- **Auth is Neon Auth** (`@neondatabase/auth`). There is **no users table** in
  this database. Display names come from the workspace session and must be
  captured **at event time** into audit `metadata` as `actorName` — you cannot
  join to resolve a user later.
- **Server actions** live in `src/features/decision-platform/actions.ts`.
  Pattern: `authorize("permission")` (from `src/lib/authz/policy.ts`, returns
  `{ authUserId, organizationId, role, displayName }`), org-fence every query
  by joining through `sites`/`scenarios`, batch audit events with the data
  write via `db().batch`, `revalidatePath`, return `ActionState` (`{ error? }`).
  Client forms use the shared `FormWithState` (`useActionState`) so validation
  and submission errors render inline.
- **Env config** is validated centrally in `src/lib/config/env.ts`
  (`serverEnv()`). Required: `NEON_AUTH_BASE_URL` (https), `NEON_AUTH_COOKIE_SECRET`
  (>= 32 chars), `DATABASE_URL` (postgres). Everything else defaults safely
  (`BACKGROUND_JOBS_MODE=inline`, `REPORT_ARTIFACTS_MODE=dynamic`,
  `PUBLIC_REGISTRATIONS_ENABLED=false`). Optional keys gate features:
  `GOOGLE_SOLAR_API_KEY`, `QSTASH_TOKEN`, `UPSTASH_REDIS_REST_URL/_TOKEN`,
  `RESEND_API_KEY`, etc. A missing required var **fails the build/startup with
  a named error** — that is by design.
- **Repo lint rules:** `npm run lint` = ESLint + `npm run check:dashes`
  (`scripts/check-prohibited-dashes.mjs`) which **rejects em/en dashes** in
  source — use ASCII hyphens only. ESLint also enforces
  `react/no-unescaped-entities` (escape apostrophes in JSX).
- **Tests:** Vitest, ~574 passing. Integration tests live in
  `src/db/isolation.integration.test.ts` and
  `src/features/workspace/most-actionable.integration.test.ts` and are
  **skipped unless `TEST_DATABASE_URL` is set** — they exist but do not run in
  CI/local by default.
- **Verification before any handoff:** `npm run typecheck && npm run lint &&
  npm test`. `npm run build` requires the three env vars (placeholder values
  are enough to prove the build; do not commit `.env`).

---

## 2. What was built across all sessions (by area)

### 2.1 Projects, portfolio, and next-step logic
- Extracted the **next-action resolver** (continue assessment vs. review
  recommendation vs. open proposal, driven by run/output state) into one
  shared function used by both the scenario detail page and the projects page
  cards.
- Projects page CTAs now use the **true latest scenario per site** (distinct on
  site, ordered newest, including run state) instead of the first row on the
  page; removed the dead `assumptionVersion` fetch from `listScenarios`.
- Added an org-level **"Continue" hero** above the project cards (most
  actionable scenario across all projects, one primary CTA) and the same hero
  on the `/workspace` landing page.
- The resolver is **run-state aware**: queued/running authoritative runs return
  "Calculation in progress" instead of sending the user to redo in-flight work.
- Integration test seeds scenarios with different run states and asserts
  `mostActionableScenario` ordering (unfinished work first, then most recently
  active ready scenario, never archived).
- Portfolio table gained **per-option delete** (soft delete, runs retained for
  audit) with a confirmed Delete control.

### 2.2 Shared systems catalog
- One shared **SYSTEMS catalog** (id, label, icon, description, recommended,
  formName) now drives the new-site wizard, the change-systems form, and the
  system badge renderer. The battery gap was resolved by wiring a
  `batteryEnabled` site column through schema, forms, and queries (no dead
  Battery card).

### 2.3 Simulation engine — EU/Asia market modeling
- Replaced the single peak-sun-hours value with a **monthly solar-resource
  profile per market** stored in the regional presets (tilt, snow loss,
  temperature derating), reporting annual vs. representative-day yield so
  European and Japanese winter performance simulates correctly.
- **Export caps and curtailment** (e.g., Vietnam rooftop export limits): export
  power cap with clipped solar reported; sizing trades off inverter clipping,
  the cap, and battery storage.
- **Demand charges** (per-kW) with monthly peak-demand tracking; peak
  before/after and demand-charge savings reported — the dominant battery value
  driver for Indian/SEA C&I customers.
- **Export compensation** in the tariff model: export price (feed-in /
  net-billing), self-consumption ratio KPI, monthly netting — one capability
  covering EU net billing, Japan FIP, and India time-aware net metering.
- **Shading model**: hourly shade factor per month from raster data flowing
  into the solar profile and the annual report.
- **Weather provenance badge** on reports/plans: measured climatology vs.
  synthetic default, so every result states its solar-data basis.
- **Google Solar API** as an optional, key-gated provider behind the existing
  lookup (`buildingInsights` for rooftop panel layout; NASA POWER remains the
  always-on fallback), with the EEA restriction surfaced in the UI
  (`GOOGLE_SOLAR_EEA_RESTRICTED`).

### 2.4 Delivery workspace (`/workspace/decisions`, Phases 2–7)
The page is a server component (`src/app/workspace/decisions/page.tsx`)
running one big `getWorkspaceSummary` query plus per-type audit-history
queries; each phase is a `settings-card` with a `useActionState` form
(`FormWithState`) and a record list beneath it.

- **Phase 2 — Trusted market data.** Submit for review; list with approve /
  reject controls; rejection carries a **reason** shown under the row and in
  the resubmit form; rejected records can be **edited and resubmitted**
  (restarts the loop, clears reviewer evidence and notes). Approved records
  become the **active rate basis**: the newest approved tariff for a market is
  resolved into the simulation's tariff defaults.
- **Phase 3 — Optimize a scenario.** Request a constrained annual search
  through the signed background-job path (QStash, inline fallback); worker
  writes `optimization.start/succeed/fail` audit events.
- **Phases 4–7 — Fleet assets, finance cases, private procurement (RFQs),
  operational telemetry.** Create/delete forms with records listed under each
  form, delete controls, and full audit trails.
- **Audit trails everywhere.** `listAuditHistory(organizationId, subjectType,
  recordIds)` returns the org-fenced trail oldest-first, grouped by record.
  `auditActionLabel` (in `src/domain/market-data.ts`) maps verbs:
  `submit/approve/reject/resubmit/create/update/delete/request/start/succeed/
  fail/cancel`. Subject types: `market_data_record`, `fleet_asset`,
  `finance_case`, `procurement_rfq`, `telemetry_connection`,
  `optimization_study`. Every create/delete/transition writes an audit event
  **batched with the write**, with `actorName` in `metadata`.
- **Record detail views.** Each row expands into a Details disclosure showing
  the audit timeline and the stored payload via a recursive `JsonDetail`
  renderer. Finance cases are formatted as a report
  (`formatFinanceCaseForDisplay` in `src/domain/project-finance.ts`) with
  money in the market currency (joined through scenario -> site ->
  `countryCode`).

### 2.5 Optimization studies — results, comparison, sensitivity, tuning
- **Results page** `/workspace/decisions/optimization/[studyId]`
  (`src/app/workspace/decisions/optimization/[studyId]/page.tsx`,
  `force-dynamic`, org-fenced via `getOptimizationStudy`): recommended
  configuration card (solar/battery/inverter, CAPEX, lifecycle cost, renewable,
  unserved, emissions, explanation), the full evaluated search space table, and
  explicit **failed / not-completed** states.
- **Compare section**: the scenario's saved design evaluated under the
  **same cost model** as the candidates — `evaluateConfiguration` was extracted
  from the search loop so both sides use identical math
  (`getSavedDesignMetrics`). Honest verdict line when the recommendation wins
  or loses, and explicit callout when the saved design violates constraints.
- **Search design card**: the objective's actual scoring components with real
  weights (`objectiveWeightings`), the exact candidate grid searched
  (PV/battery/inverter lists + configuration count), constraints, and unit
  costs.
- **Cost sensitivity**: `costSensitivityAnalysis` re-ranks the top feasible
  frontier at 0.8x / 1x / 1.2x unit costs under the real objective score
  (~10 annual sims, not the full ~9s re-search — the card says "top feasible
  configurations re-ranked").
- **Tunable balanced-objective weights** (the recent work, read carefully):
  - The problem payload carries a `weights` object
    `{ lifecycleCost, renewableShortfall, unserved }`; zod `.default()` fills
    `DEFAULT_BALANCED_WEIGHTS = { 1, 1e10, 1e12 }` so old studies and the other
    objectives are unchanged. Only `balanced` honors weights.
  - **Raw cap** `MAX_BALANCED_WEIGHT = 1e15`: the schema **clamps** (transform,
    not reject) so legacy stored weights parse and render; `clampBalancedWeights`
    reports changes and the results page shows an amber **clamp notice** and
    prefills the re-run form with clamped values.
  - **Form ratios**: the tuning UI exposes weights as **ratios to the defaults**
    (1 = original emphasis), capped at `MAX_BALANCED_WEIGHT_RATIO = 1000`.
    `balancedWeightRatio` / `balancedWeightsFromRatios` convert;
    `balancedWeightsError` validates ratios and surfaces an inline error
    ("must not exceed 1000x the default weight") for new submissions, while
    stored studies still clamp. Form field names: `weightLifecycleCost`,
    `weightRenewableShortfall`, `weightUnserved` (ratio values), `objective`.
  - **Reset to defaults** button remounts the weight inputs via a `key`.
  - **Re-run flow**: `rerunOptimizationStudyAction` + `rerunProblem` create a
    NEW study that inherits the stored candidate grid/constraints/costs with
    new objective/weights, then `redirect()` to the new study's page (the
    redirect must live OUTSIDE the try/catch so `toActionError` cannot swallow
    it). The re-run card shows for succeeded-with-recommendation and failed
    studies only. Feasibility depends only on constraints, so re-runs change
    ranking, not the feasible set — documented in the card copy.

---

## 3. Files that matter most

- `src/db/schema.ts` — all tables (delivery platform at lines ~756+).
- `/drizzle/0011_aspiring_alice.sql` — creates `market_data_records`,
  `audit_events` (metadata jsonb), `optimization_studies`, `fleet_assets`,
  `finance_cases`, `procurement_rfqs`, `supplier_quotes`,
  `telemetry_connections`.
- `src/features/decision-platform/actions.ts` — all server actions.
- `src/features/decision-platform/queries.ts` — summary + recent-record +
  audit-history + study queries.
- `src/features/decision-platform/optimization-worker.ts` — QStash/inline
  worker writing lifecycle audit events.
- `src/domain/optimizer.ts` — problem schema, scoring, weights, clamping,
  ratios, `rerunProblem`, `costSensitivityAnalysis`, `evaluateConfiguration`.
- `src/app/workspace/decisions/page.tsx` + `optimization/[studyId]/page.tsx`.
- `src/features/workspace/components/` — `form-with-state.tsx`,
  `optimization-controls.tsx`, `optimization-rerun-form.tsx`,
  `market-data-review-controls.tsx`, `market-data-resubmit-form.tsx`,
  `record-delete-button.tsx`.
- `src/lib/config/env.ts` — the env contract.

---

## 4. Migration-critical invariants (do not break these)

1. **No users table.** Any "who did X" attribution must be captured as
   `metadata.actorName` in the audit event at write time. Never add a join
   against a users table.
2. **Audit events are written in the same `db().batch` as the data change** —
   an event without its row (or a row without its event) is a bug.
3. **Every read is org-fenced.** Delivery queries join through
   `sites.organizationId` (scenarios -> sites, studies -> scenarios -> sites).
   The integration tests pin that a foreign org's rows never leak.
4. **Stored jsonb must stay parseable.** `optimization_problem.weights` is
   optional in stored rows (defaults apply on parse) and the schema must
   **clamp, never reject**, out-of-range legacy values. New validation lives
   at the form boundary, not the schema.
5. **The form speaks ratios; the engine speaks raw weights.** `weights` in the
   problem payload is ALWAYS raw (1 / 1e10 / 1e12 scale). Only the tuning UI
   and its action parsing deal in ratios.
6. **No em/en dashes** anywhere in source; no unescaped apostrophes in JSX.
7. **Build requires env**: never claim "the build is broken" without first
   providing the three required env vars (placeholders suffice for CI-style
   checks).

---

## 5. How to verify work

```bash
npm run typecheck        # tsc --noEmit
npm run lint             # eslint + check:dashes
npm test                 # vitest (~574 passing, integration tests skip w/o TEST_DATABASE_URL)
npm run build            # needs .env with the 3 required vars; placeholder values are fine
npm run db:check         # pre-deploy gate: target DB must have every migration (needs DATABASE_URL_UNPOOLED)
npm run db:schema-check  # structural baseline: live schema must match the latest migration snapshot
npm run deploy:verify    # post-push gate: production deployment must run the pushed commit (needs VERCEL_TOKEN)
```

New features follow the repo patterns: server action -> org-fenced query ->
client `FormWithState` form -> record list with audit timeline; domain logic
in `src/domain/*` with vitest coverage; schema changes via
`npm run db:generate` + a committed migration + `npm run db:migrate`.

---

## 6. The current snag — READ THIS FIRST

**Observed:** `https://energymonitoringdashboard.vercel.app/workspace/decisions?scenario=<uuid>`
renders Vercel's generic error page ("We hit an unexpected problem.",
reference code `3701859960`). The `/workspace/decisions` page is a server
component that runs `getWorkspaceSummary` (queries market_data_records,
optimization_studies, fleet_assets, finance_cases, procurement_rfqs,
supplier_quotes, telemetry_connections, sites, scenarios, assumption_sets)
plus `listAuditHistory` for six subject types. **If any of those tables is
missing in the deployed database, the page 500s exactly like this.**

**Most likely cause:** schema/code drift — the deployed Neon database has not
been migrated to `0011_aspiring_alice.sql` (or later), while the deployed code
queries the new tables. The schema in `src/db/schema.ts` and the migration SQL
are consistent in-repo; the production DB is the suspect.

**Verification and fix (do this before any other work):**
1. Confirm the deployed commit: `git log --oneline origin/main -1` (expect
   `0b68148` or later).
2. Run the pre-deploy guard against production:
   `DATABASE_URL_UNPOOLED=<direct-neon-url> npm run db:check` — it compares
   every migration in `drizzle/meta/_journal.json` (by file hash) against the
   database's `__drizzle_migrations` table and exits 1 listing anything
   missing. It is the same truth `drizzle-kit migrate` uses.
3. If it fails, run `npm run db:migrate` with `DATABASE_URL_UNPOOLED` pointed
   at the production Neon database, or apply the missing SQL files in order.
4. Re-check the page; also verify `/workspace/decisions/optimization/[studyId]`
   and the Phase 2-7 record lists render.

**Prevention going forward (the pre-deploy gate):** never deploy code that
reads a table/column before the migration that creates it has been applied to
the target database. The gate is `DATABASE_URL_UNPOOLED=<target> npm run db:check`
(script: `scripts/check-migrations.ts`) — CI's `verify` job now runs it on
every push/PR against the repo's `DATABASE_URL_UNPOOLED` secret (the deploy
target), so a PR fails when that database lacks the latest migrations; also
run it before any manual `vercel deploy`; exit 1 blocks the deploy and names
the missing migrations.
For any schema change: `npm run db:generate`, commit the migration, apply it
locally AND to the deployment database, and only then deploy. If you change
`audit_events` metadata usage, jsonb payload shapes, or the `weights` field,
remember the stored-data invariants in section 4 — old rows must always keep
parsing.
