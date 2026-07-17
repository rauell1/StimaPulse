# SafariCharge V2

A focused planning workspace for solar, battery storage, and EV infrastructure across Africa. It moves an engineer or energy manager from site assumptions to a defensible system decision without exposing the calculation engine's internal complexity.

Product direction and engineering rules live in [V2_BLUEPRINT.md](./V2_BLUEPRINT.md) — read it before adding features or backend services.

## Current implementation status

**Implemented**
- Marketing landing page (all figures on it are labeled illustrative demo data).
- Email/password and Google sign-in via Neon Auth, with schema-validated inputs and safe redirects.
- Protected `/workspace` shell (server-side session check + proxy middleware). The three-step workspace is a placeholder — Overview, Plan, and Projects are not built yet.
- Typed startup environment validation, structured JSON logging with sensitive-field redaction, security headers, error boundaries, and `/api/health` + `/api/ready` endpoints.
- Unit tests (vitest) for the security-sensitive modules.

**Planned, not implemented**
- Overview / Plan / Projects destinations; site profiles; calculation engines (browser preview and authoritative server runs); organizations and RBAC; PostgreSQL schema and migrations; background jobs; file uploads; Python services; reports.

Design documents for the unbuilt parts: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), [docs/DATABASE_DESIGN.md](./docs/DATABASE_DESIGN.md), [docs/SCALABILITY.md](./docs/SCALABILITY.md), [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md), [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md), [docs/PRODUCTION_READINESS_AUDIT.md](./docs/PRODUCTION_READINESS_AUDIT.md).

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS v4.
- Neon Auth (`@neondatabase/auth`) for authentication.
- zod for runtime validation; vitest for tests.
- Planned: PostgreSQL (Neon) for durable data; Python for optimization/forecasting/validation; Rust only if a measured need appears.

> **Note:** This repo uses Next.js 16, which has breaking changes vs. older versions. Consult `node_modules/next/dist/docs/` before writing Next.js code (see AGENTS.md).

## Getting started

Prerequisites: Node.js 20+ and npm; a Neon project with Auth enabled.

```bash
npm install
cp .env.example .env.local   # then fill in values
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
- **Background jobs:** design only; no queue provider selected.
- **File storage:** design only; no provider selected.
- **Health checks:** `GET /api/health` (liveness), `GET /api/ready` (readiness).
- **Deployment:** guidance in [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md); no verified production pipeline yet.

## Troubleshooting

- **"Invalid server environment: …" at startup** — a required variable in `.env.local` is missing or malformed; the error names the variable and rule.
- **Redirect loop on /workspace** — session cookie missing/expired; check `NEON_AUTH_BASE_URL` matches your Neon project and the cookie secret is stable across restarts.
- **`/api/ready` returns 503** — required configuration failed validation; check server logs (values are never printed).
