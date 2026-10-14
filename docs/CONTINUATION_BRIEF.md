# StimaPulse V2 — Continuation Brief (for the next engineer/agent)

> Historical record. For the current deployed architecture, CI and release procedure, use [CURRENT_STATE.md](./CURRENT_STATE.md) and [DEPLOYMENT.md](./DEPLOYMENT.md). Version numbers and test counts below describe the original review.

You are a senior engineer continuing work on StimaPulse V2 — a live, working
solar/storage/EV planning workspace for African energy markets. Phases 0–7 of a
V1→V2 migration are complete and deployed. Your job is to make targeted
improvements without regressing what works. Treat the filesystem and git history
as the only source of truth — do not assume anything described in prior
conversations still exists; verify it.

## Repositories & environment

- Work only in: `C:\Users\royok\OneDrive\Documents\Coding\safaricharge-v2`
- GitHub: `rauell1/StimaPulse` (branch: `main`). CI runs on every push/PR
  (`.github/workflows/ci.yml`) and MUST stay green.
- Deployed on Vercel (project "stimapulse") at https://stimapulse.com, which
  auto-deploys from `main`. `www.stimapulse.com` and the former
  `energymonitoringdashboard.vercel.app` redirect there with 308.
- Database: Neon Postgres, project "StimaPulse". Branches: `production`, `dev`
  (copied from production; what `.env.local` points at for local dev, including
  Neon Auth) and per-preview `preview/*` branches created by the Vercel
  integration. The project has a 10-branch limit, so delete preview branches
  for merged work. NEVER run migrations directly against production without a
  rehearsal on a branch first.
- V1 (old app) lives in a separate repo/Supabase project. Do NOT modify it. Its
  data migration is closed (V1 held no real user data); the machinery stays in
  `scripts/migration/` but you won't need it.

## Read before changing anything

1. `AGENTS.md` and `CLAUDE.md` — repo rules. This is Next.js 16; its APIs differ
   from older versions. Read the installed docs under
   `node_modules/next/dist/docs/` before touching routing, middleware/proxy,
   caching, server/client boundaries, or metadata.
2. `V2_BLUEPRINT.md` — product direction and engineering rules.
3. `docs/MIGRATION_PLAN.md` — phase-by-phase record of what was built and what is
   deferred/blocked (with reasons). This is your map.
4. `docs/ADR-0002` (authoritative runs), `docs/ADR-0003` (report delivery) — the
   deferred-infrastructure decisions and why.
5. `docs/VALIDATION.md` — what the calculation engine is and isn't validated for.
6. `docs/PRODUCTION_READINESS_AUDIT.md`, `docs/THREAT_MODEL.md` — status matrices.

## Current verified state (spot-check before relying on it)

- Stack: Next 16.2.10, React 19, strict TypeScript, Tailwind v4, Neon Auth,
  Drizzle ORM + `@neondatabase/serverless`, zod, vitest. ~264 tests.
- Auth: email/password + Google via Neon Auth; `src/proxy.ts` protects
  `/workspace`.
- Workspace: Overview / Plan (9-step stepper with a live deterministic preview) /
  Projects (sites, versioned scenarios, duplicate, compare, cursor pagination).
- Tenancy: organizations + org-scoped everything; central authorization in
  `src/lib/authz/` (`can()` + `resolveActor`). Audit events on privileged
  actions.
- Engine: `src/domain/` — contract v1.0.0 (zod), preview + authoritative server
  engines, 12 fixtures (F1–F12), conservation-enforced, deterministic, NO
  hardcoded regional values. NASA POWER lookup for solar resource.
- Reports rendered from immutable runs (print-to-PDF) + JSON export.
- Observability: `/api/health`, `/api/ready` (with DB check), structured logging
  with redaction, a client-error beacon (`/api/client-error` +
  `src/app/error.tsx`) that surfaces browser crashes in Vercel logs.
- Scripts: `npm run dev | build | start | lint | test | typecheck |
  db:generate | db:migrate | db:seed`.

## Non-negotiable guardrails

- **Engine correctness:** energy conservation (<0.1% residual — the engine throws
  otherwise), determinism (identical inputs → identical outputs), and NO country/
  currency/tariff/emissions/feed-in constants in engine code — all arrive as
  data. Keep fixtures F1–F12 green; add a fixture for any new engine behavior.
- **Tenancy:** every org-scoped read/write must go through `can()`/`resolveActor`
  with the org id derived from the verified session, never from client input.
- **Auth proxy:** RSC and Server-Action requests must NOT receive an HTML
  redirect from middleware (Next error E394). This is handled by
  `isRscOrActionRequest` in `src/proxy.ts` — do not regress it.
- **Honesty in UI:** no illustrative/fake numbers on authenticated pages; reports
  and comparisons come only from persisted runs; preview results are always
  labeled non-authoritative.
- **Resilience:** mutations fail loudly; page-level reads degrade gracefully via
  `src/features/workspace/safe-query.ts`. Preserve this split.
- **Secrets:** `.env*` is gitignored (except `.env.example`). Never commit
  secrets or print them in logs.

## Working method

- Before every commit run: `npm run lint && npm run typecheck && npm test &&
  npm run build`. All must pass. Do not describe work as done without this.
- Database changes: edit the relevant file under `src/db/schema/` → `npm run db:generate` (commit the
  SQL) → apply to a Neon BRANCH and verify → only then production. Migrations use
  the unpooled URL; app queries use the pooled one.
- Commit focused, reviewable changes with clear messages (match the existing
  style). One concern per commit. Do not push broad rewrites.
- To diagnose production issues: read the client-error beacon and Vercel runtime
  logs/errors, and probe `/api/ready`. Don't guess.
- If a task is blocked on a decision or credential only the owner (Roy) can
  provide, do the part you can, document the blocker explicitly, and surface it —
  do NOT stall or fabricate. Do not invent tariff/emissions figures.

## Where to start (recommended first task)

**Account recovery & session completeness.** Real users currently cannot reset a
forgotten password or manage sessions, and email-verification behavior is
unconfirmed (the V1-claim flow already reads `session.user.emailVerified`).

1. Audit what Neon Auth already provides (read the installed `@neondatabase/auth`
   package + its README; check the existing `/api/auth/[...path]` handler).
2. Fill the gaps with UI: forgot-password / reset flow, email verification
   prompt + resend, and a basic session / sign-out-everywhere view. Reuse the
   validated-input + accessible-form patterns already in
   `src/features/authentication/`.
3. Add unit tests for any new validation/redirect logic; add an E2E test if you
   introduce a test harness (see backlog).

Definition of done: a user who forgets their password can recover it end-to-end;
verification state is correct; lint/typecheck/tests/build green; no secrets
committed; verified against the deployed preview.

## Prioritized backlog (after the first task)

**Decision-free (you can just do these well):**

- E2E/browser tests (Playwright) for the critical signed-in flows: sign-in →
  create org/site → Plan → save scenario → authoritative run → report. Lock in
  what currently works. Do not require production secrets.
- Full nonce-based Content-Security-Policy (deferred since the first audit —
  THREAT_MODEL T4). Must not break Next hydration, fonts, Neon Auth, or OAuth.
- Product depth in Plan/Overview: sizing helpers and a recommendation "why"
  narrative (port logic from V1's engines as REFERENCE, re-derived against the
  domain contract — never copy regional constants).
- Accessibility + mobile-polish pass across the workspace.
- Locale-aware number/date/currency formatting via `Intl` throughout.
- Component catalogs (battery/panel/inverter) — V1 reference data was archived;
  re-seed with provenance and versioning, wire into the system step.

**Decision-gated (build what you can; surface the blocker to Roy):**

- Reviewed regional tariff/preset DATA for the 8 markets (KE NG ZA GH RW UG TZ
  EG). Seeds are flagged `completeness: "partial"` on purpose. You can build the
  schema/import path and validation; Roy must supply/approve real tariff figures
  and sources. This is the highest-value item for real-world usefulness.
- Distributed queue provider + Python optimization/forecasting/validation
  services (ADR-0002). Needs a hosting decision. The job-record contract is
  already queue-ready; the parity suite gates any new engine.
- Object storage (Vercel Blob or S3) for persisted report artifacts + signed
  download URLs (ADR-0003). The `generated_reports` table already exists.
- Edge rate limiting for auth endpoints (Upstash Redis or Vercel WAF).
- pvlib/SAM numeric validation harness (needs Python hosting).
- Multi-organization / workspace switching (today it's one org per user).

**Security housekeeping to flag to Roy (not code):**

- The V1 database password was shared in plaintext during migration setup and
  should be rotated.

Start by confirming the current state with the checks above, then either take
the recommended first task or ask Roy which backlog item to prioritize.
