# StimaPulse V2

StimaPulse V2 is a comprehensive planning workspace and AI-assisted decision platform for solar, battery storage, and EV infrastructure across Africa. It accelerates the engineering workflow—moving energy managers from raw site documents to a defensible system decision—without exposing the calculation engine's internal complexity.

Powered by a deterministic calculation engine, PostgreSQL (Neon) with Drizzle ORM, and Next.js 16 (React 19), the platform features intelligent **AI Document Extraction** to instantly parse PDF RFQs, and an integrated **StimaPulse AI Assistant** (powered by Llama 3.1 70B via NVIDIA NIM) to help users interrogate calculation runs, explore scenarios, and understand dispatch profiles interactively.

Product direction and engineering rules live in [V2_BLUEPRINT.md](./V2_BLUEPRINT.md) — read it before adding features or backend services.

For the maintained operational snapshot and current priorities, see [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md). Migration plans and continuation briefs are historical records rather than active backlogs.

## Current implementation status

**Implemented** (migration phases 0–7 complete; see [docs/MIGRATION_PLAN.md](./docs/MIGRATION_PLAN.md))
- Marketing landing page with institutional buyer journeys (all figures on it are labeled illustrative demo data).
- Extended RFQ/assessment request intake flow (file uploads gated).
- Email/password and Google sign-in via Neon Auth, with schema-validated inputs and safe redirects.
- Workspace with the four destinations: **Overview** (DB-backed status + next best action), **Projects** (sites, versioned scenarios, duplication, side-by-side comparison from persisted runs, cursor pagination), **New assessment**, **Delivery**.
- Organizations with server-enforced RBAC (central `can()` policy, 4 roles), audit events on privileged actions, tenant isolation verified against a live database.
- PostgreSQL (Neon) via Drizzle with committed migrations; 13 application tables including append-only assumption sets and immutable calculation runs.
- Calculation engine v1.0.0 (browser preview + authoritative server runs): energy-conserving, deterministic, tariff-aware dispatch with threaded battery SOC, tested financial definitions (NPV/IRR/LCOE), 12-fixture verification suite, zero hardcoded regional values. Per-org daily run quotas; job records with event trails and idempotency.
- **AI Document Extraction**: Robust background extraction of PDF/document data using an isolated NVIDIA NIM model. Decoupled from Webhook timeouts via background processing (`after()`) and frontend polling (`<AutoFillButton />`) for a responsive UI.
- **StimaPulse AI Assistant**: An inline floating chat widget inside the workspace, powered by `meta/llama-3.1-70b-instruct` (128k context window). Provides instant, context-aware answers about the active calculation run or preview without blocking or crashing on Vercel timeouts.
- Engineering reports rendered from persisted runs (print-to-PDF) and JSON run exports; validation scope in [docs/VALIDATION.md](./docs/VALIDATION.md).
- V1 data-migration machinery (rehearsed; production cutover was a verified no-op — V1 held no user data).
- Typed startup environment validation, structured JSON logging with redaction, security headers, error boundaries, `/api/health` + `/api/ready` (with DB check), CI (lint/typecheck/tests/audit/build/migration-drift).
- A broad Vitest suite, env-gated database integration tests, and Playwright coverage for public and optional authenticated journeys.
- Decision-platform expansion: chronological annual simulation, governed market data, explainable optimization, fleet/depot and seasonal pumping models, structured project finance, private procurement, and vendor-neutral telemetry reconciliation. See [docs/DECISION_PLATFORM.md](./docs/DECISION_PLATFORM.md).

**Implemented but externally gated**
- Forecasting, optimization, scientific-validation, telemetry, tariff, catalog, procurement, queue, and artifact contracts are present. Production activation still requires approved data, deployed services, credentials, operational ownership, or commercial decisions as described in [docs/INTEGRATION_GATES.md](./docs/INTEGRATION_GATES.md).

Design documents for the unbuilt parts: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), [docs/DATABASE_DESIGN.md](./docs/DATABASE_DESIGN.md), [docs/SCALABILITY.md](./docs/SCALABILITY.md), [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md), [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md), [docs/PRODUCTION_READINESS_AUDIT.md](./docs/PRODUCTION_READINESS_AUDIT.md).

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS v4.
- Neon Auth (`@neondatabase/auth`) for authentication.
- zod for runtime validation; vitest for tests.
- PostgreSQL (Neon) provides durable data through Drizzle; Python services cover optimization and scientific validation where deployed; Rust remains deferred until a measured need appears.

> **Note:** This repo uses Next.js 16, which has breaking changes vs. older versions. Consult `node_modules/next/dist/docs/` before writing Next.js code (see AGENTS.md).

## Getting started

Prerequisites: Node.js 20.9+ and npm; CI uses Node.js 24; a Neon project with Auth enabled.

```bash
npm install
cp .env.example .env.local   # then fill in values
npm run doctor
npm run dev
```

### Environment variables

Documented in [.env.example](./.env.example). Required:

- `NEON_AUTH_BASE_URL` — Neon Auth endpoint (https), from the Neon console.
- `NEON_AUTH_COOKIE_SECRET` — ≥ 32 chars; `openssl rand -base64 32`.
- `DATABASE_URL` — pooled Neon Postgres URL (application queries).
- `DATABASE_URL_UNPOOLED` — direct URL (drizzle-kit migrations only).

Validation happens at startup (`src/lib/config/env.ts`); missing or malformed values fail the boot with a named error that never echoes the value.

## Commands

```bash
npm run dev        # development server
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
npm test           # vitest unit tests
npm run build      # production build
npm start          # serve the production build
npm run doctor     # check local runtime, Git, and environment readiness
```

## Folder structure

```text
src/
  app/                routes, route handlers, error boundaries
  features/           feature-owned components, schemas, content
    authentication/   sign-in form + credential schemas
    marketing/        landing-page content (demo fixtures, labeled)
  lib/
    api/              response envelope + request ids
    config/           typed env validation
    observability/    structured logger + redaction
    security/         redirect safety, rate-limit policy
  proxy.ts            route protection for /workspace
docs/                 audit, threat model, architecture, designs
```

## Architecture principles

- Next.js/TypeScript own the web app and orchestration; heavy science moves to Python services later; Rust/Go are deferred until measured need.
- No country, tariff, currency, utility, or emissions assumption is hardcoded — such values arrive as versioned data.
- Every authoritative calculation will record its inputs and engine version; browser previews are always labeled non-authoritative.
- The product must work without AI.
- Single app until a real shared package or Python service exists — no premature monorepo.

## Security

See [SECURITY.md](./SECURITY.md) and [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md). Highlights: HttpOnly/Secure/SameSite=Strict session cookies, security headers incl. HSTS and frame-ancestors 'none', open-redirect protection, log redaction, no `NEXT_PUBLIC_*` secrets.

## Operational status

- **Database/migrations:** Drizzle ORM with committed migrations (`drizzle/`); 12 application tables (tenancy, scenarios, versioned assumptions, immutable calculation runs, regional presets, audit). `npm run db:generate` / `db:migrate` (uses `DATABASE_URL_UNPOOLED`) / `db:seed`. Central authorization policy in `src/lib/authz/`. Regional preset seeds are flagged `partial` pending tariff source review.
- **Background jobs:** authoritative runs use signed, retrying QStash delivery when `BACKGROUND_JOBS_MODE=qstash`; local/test environments can execute inline. Successful runs can enqueue private JSON reproducibility artifacts in Vercel Blob.
- **File storage:** private reproducibility artifacts can use Vercel Blob when queue mode and credentials are configured.
- **Health checks:** `GET /api/health` (liveness), `GET /api/ready` (readiness).
- **Deployment:** CI verifies migrations and confirms that the expected commit reaches the configured Vercel production project. See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

## Troubleshooting

- **"Invalid server environment: …" at startup** — a required variable in `.env.local` is missing or malformed; the error names the variable and rule.
- **Redirect loop on /workspace** — session cookie missing/expired; check `NEON_AUTH_BASE_URL` matches your Neon project and the cookie secret is stable across restarts.
- **`/api/ready` returns 503** — required configuration failed validation; check server logs (values are never printed).
