<!-- header:start -->
<div align="center">

# StimaPulse

**StimaPulse: an AI-assisted planning and decision platform for solar, battery storage and EV charging infrastructure across Africa, from site documents to a defensible system decision.**

[![Live: stimapulse.com](https://img.shields.io/badge/Live-stimapulse.com-0d9488?style=for-the-badge&logo=cloudflare&logoColor=white)](https://stimapulse.com) ![Status: live](https://img.shields.io/badge/Status-Live-2ea44f?style=for-the-badge) ![Private repository](https://img.shields.io/badge/Repo-Private-555555?style=for-the-badge&logo=github)

![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white) ![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white) ![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white)

[Live site](https://stimapulse.com) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)

</div>

---
<!-- header:end -->

StimaPulse helps teams plan solar, battery storage, and EV charging projects. Start with your location and electricity needs, compare an equipment option, and review estimated costs and savings before making a decision.

The workspace uses plain language and keeps detailed calculations available when needed. AI can help read supported documents and explain results when the required services are configured; extracted information still needs review.

## Using the workspace

Organization owners and administrators can open **Plan and usage** to see their
allowance and request an upgrade or renewal. Payments are confirmed externally;
platform administrators record the payment reference and expiry before paid
access starts. Expired plans use Free allowances while keeping saved results.
See [Manual plans and payments](docs/MANUAL_PLANS.md) for limits and email scheduling.

1. **Home:** continue your current project or start a new one.
2. **Projects:** open a saved project, compare options, or review a report.
3. **New assessment:** work through **Your power needs → Your system → Review and save**. Your personal draft saves as you work. Wait for **Saved** before closing the page. Return to the same assessment to continue, then use the final Save button to create a finished assessment version.
4. **Quotes and costs:** choose one task at a time: supplier quotes, project costs, equipment monitoring, equipment comparison, equipment list, or prices and sources.

Enter money in normal currency amounts, as on a bill or quotation. For example, enter `120000.50` for KES 120,000.50. The server converts amounts into the stored format, using the project's currency. Currencies without fractional units, such as UGX, accept whole numbers.

If draft saving fails, keep the page open and select **Retry**. If another tab saved newer work, choose **Reload latest draft** to review it; this replaces this page's unsaved changes after confirmation. Drafts belong to your account and organization, are stored on the server, and expire after 90 days without updates. Draft saving does not calculate or publish a new assessment version. Forms show entry errors beside the affected fields, and active calculations update their results page automatically.

Results start with upfront cost, first-year energy savings, and estimated payback. Savings are before maintenance and replacement costs; actual performance may differ. Important concerns and missing electricity prices remain visible. Open **View details** for charts, equipment checks, and calculations. Confirm electricity prices against a current bill or schedule before calculating saved results.

### Solar assessments and actual performance

Location settings now include optional hourly weather assessments, panels that collect sunlight on both sides, and an illustrative carport shading study. You can also estimate electricity demand from an equipment list. On a completed engineering report, **Check actual solar readings** accepts an inverter or meter CSV and saves data-quality checks, performance comparisons, and optional long-term loss estimates.

These checks share saved evidence with the proposal, Word, and PDF. They require the separately hosted Python solar service; unavailable services remain clearly labelled and the simpler planning assessment stays usable. Typical weather is an estimate, and a carport illustration is not a site survey. See [Solar service setup and modelling scope](docs/SOLAR_SCIENCE.md) for configuration, verification, and sources. No database migration is required for these optional run snapshots.

### UI principles

- Give each page one clear purpose and one primary next action.
- Use familiar words; keep specialist settings under optional details.
- Show the currency beside money fields and reuse known project information.
- Label estimates clearly. Keep review requirements and important warnings visible.
- Keep controls usable on small screens and with a keyboard. Do not claim a task is complete while it is still being processed.

Product direction and engineering rules live in [V2_BLUEPRINT.md](./V2_BLUEPRINT.md) - read it before adding features or backend services.

For the maintained operational snapshot and current priorities, see [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md). Migration plans and continuation briefs are historical records rather than active backlogs.

## Current implementation status

**Implemented** (migration phases 0-7 complete; see [docs/MIGRATION_PLAN.md](./docs/MIGRATION_PLAN.md))
- Marketing landing page with institutional buyer journeys (all figures on it are labeled illustrative demo data).
- Extended RFQ/assessment request intake flow (file uploads gated).
- Email/password and Google sign-in via Neon Auth, with schema-validated inputs and safe redirects.
- Workspace with the four destinations: **Home** (saved project status + next action), **Projects** (sites, versioned scenarios, duplication, side-by-side comparison from persisted runs, cursor pagination), **New assessment**, **Quotes and costs**.
- Organizations with server-enforced RBAC (central `can()` policy, 4 roles), audit events on privileged actions, tenant isolation verified against a live database.
- PostgreSQL (Neon) via Drizzle with committed migrations; 49 application tables through migration `0031_assessment_drafts` including personal working drafts, append-only assumption sets and immutable calculation runs.
- Calculation engine v1.0.0 (browser preview + authoritative server runs): energy-conserving, deterministic, tariff-aware dispatch with threaded battery SOC, tested financial definitions (NPV/IRR/LCOE), 12-fixture verification suite, zero hardcoded regional values. Per-org daily run quotas; job records with event trails and idempotency.
- **AI Document Extraction**: Robust background extraction of PDF/document data using an isolated NVIDIA NIM model. Decoupled from Webhook timeouts via background processing (`after()`) and frontend polling (`<AutoFillButton />`) for a responsive UI.
- **StimaPulse AI Assistant**: An inline floating chat widget inside the workspace, powered by the light NVIDIA model, with the heavy model as its fallback (two models only, see `docs/AI_MODELS.md`). Provides instant, context-aware answers about the active calculation run or preview without blocking or crashing on Vercel timeouts.
- Engineering reports rendered from persisted runs, JSON exports, and complete illustrated Word/PDF proposals; validation scope in [docs/VALIDATION.md](./docs/VALIDATION.md).

### Word and PDF proposal downloads

The results and proposal pages offer **Download Word** and **Download PDF**.
Word is the primary proposal download for editing; PDF is the fixed document for
sharing. **Print page** opens the browser's print dialog, rather than a second PDF
download. The proposal page, Word and PDF all render the same saved-run content
model, including financial definitions, organization branding, tables and figures.
Detailed chapters collapse on screen and expand automatically for browser printing.
Unstored solar sensitivity cases are excluded from every proposal format; viewing
or downloading a proposal never launches additional simulations.
Authenticated routes are `GET /api/runs/{runId}/export/docx` and
`GET /api/runs/{runId}/export/pdf`. They require `report.generate` permission and
retrieve the run through the organization-fenced Drizzle query. Incomplete runs
return 409; missing or foreign runs return 404.

Both files include a branded cover and contents, executive recommendation,
system diagram, daily power and battery charts, energy breakdowns, financial
projections and cash-flow charts, itemized quotations, cable checks, electricity
price evidence, warnings, delivery steps and detailed hourly schedules.
Saved chronological annual results add seasonal charts and monthly tables;
saved multi-day results add 7-, 14-, 30- and 60-day energy charts and daily tables.
Missing historical snapshots are explicitly labelled rather than regenerated.
Saved AI commentary, when present, is identified as unverified commentary.
Preview/authoritative status remains visible. Both files use the web UI's currency
formatters and proposal cash-flow helper without rerunning the simulation. The
Word file is real Office Open XML built directly with `fflate`; no `docx` library
is used. PDF generation uses `pdf-lib`. Figures are embedded PNGs rendered locally
with `@napi-rs/canvas` and the bundled, licensed Noto Sans font. Word text and tables
remain editable, with repeated table headers, chapter bookmarks and page fields.

Files use the issuing organization's name, colour and configured contact details,
with the site as the recipient. The PDF has numbered chapters, an accurate contents
page and running headers/footers. Charts have labels, units, legends and captions;
their saved data is also provided in tables. Identical run data, organization
branding, template version and locked dependencies produce identical bytes;
changing organization branding intentionally changes the document. Metadata and
filenames use the saved assessment timestamp, never the download time. Generation
requires no external service or browser. Downloads are audited and never cached.
- Organization-branded, editable Word (`.docx`) proposals with indicative quotations and system specifications. Exported names, colours and contact details are managed by organization administrators in **Workspace > Administration > Organization settings**.
- V1 data-migration machinery (rehearsed; production cutover was a verified no-op - V1 held no user data).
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
npm ci
cp .env.example .env.local   # then fill in values
npm run doctor
npm run dev
```

### Environment variables

Documented in [.env.example](./.env.example). Required:

- `NEON_AUTH_BASE_URL` - Neon Auth endpoint (https), from the Neon console.
- `NEON_AUTH_COOKIE_SECRET` - ≥ 32 chars; `openssl rand -base64 32`.
- `DATABASE_URL` - pooled Neon Postgres URL (application queries).
- `DATABASE_URL_UNPOOLED` - direct URL (drizzle-kit migrations only).

Validation happens at startup (`src/lib/config/env.ts`); missing or malformed values fail the boot with a named error that never echoes the value.

## Commands

```bash
npm run dev        # development server
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
npm test           # vitest unit tests
npm run audit:release # fail on production high/critical advisories; enforce the dated tooling exception
npm run build      # production build
npm start          # serve the production build
npm run doctor     # check local runtime, Git, and environment readiness
```

## Database setup and releases

Builds compile the app; they do not apply migrations or seed data. Apply migrations to the intended database before deploying application code that depends on them.

For a local `.env.local` file, these commands also work in PowerShell:

```powershell
node --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate
node --env-file=.env.local --import tsx scripts/check-migrations.ts
node --env-file=.env.local --import tsx scripts/check-schema-drift.ts
```

With environment variables already configured, `npm run db:release` applies migrations and verifies the ledger and schema. `npm run db:seed` is a separate, explicit operation.

Migration `0030_production_reliability` adds durable jobs, usage budgets, and privacy controls. Database migration success does not establish production readiness. Configure worker, queue, AI budget, monitoring, and consent settings and complete live acceptance using [the rollout guide](./docs/PRODUCTION_READINESS_IMPLEMENTATION.md).

Apply `0031_assessment_drafts` before deploying the draft-saving changes. The ledger check should report all **32 migrations** applied, and the schema check should match **49 tables**. See [draft protection rollout and verification](./docs/ASSESSMENT_DRAFT_ROLLOUT.md). Do not remove the draft table to roll back the app; it holds unfinished user work.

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
- No country, tariff, currency, utility, or emissions assumption is hardcoded - such values arrive as versioned data.
- Every authoritative calculation will record its inputs and engine version; browser previews are always labeled non-authoritative.
- The product must work without AI.
- Single app until a real shared package or Python service exists - no premature monorepo.

## Security

See [SECURITY.md](./SECURITY.md) and [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md). Highlights: HttpOnly/Secure/SameSite=Strict session cookies, security headers incl. HSTS and frame-ancestors 'none', open-redirect protection, log redaction, no `NEXT_PUBLIC_*` secrets.

## Operational status

- **Database/migrations:** Drizzle ORM with committed migrations (`drizzle/`); 49 application tables through `0031_assessment_drafts`. `npm run db:generate` / `db:migrate` (uses `DATABASE_URL_UNPOOLED`) / `db:seed`. Central authorization policy lives in `src/lib/authz/`. Regional preset seeds are flagged `partial` pending tariff source review.
- **Background jobs:** authoritative runs use signed, retrying QStash delivery when `BACKGROUND_JOBS_MODE=qstash`, with a post-response local fallback for the already-authorized run if delivery is unavailable. Project refreshes can resume interrupted active runs. The same atomic worker lease, tenant fence and cancellation checks apply to both paths. Local/test environments can execute inline. Successful runs can store private JSON reproducibility artifacts in Cloudflare R2.
- **File storage:** private reproducibility artifacts go to the Cloudflare R2 bucket bound as `REPORT_ARTIFACTS` when `REPORT_ARTIFACTS_MODE` enables them.
- **Health checks:** `GET /api/health` (liveness), `GET /api/ready` (readiness).
- **Deployment:** Cloudflare Workers Builds builds and deploys every push to `main`, and `GET /api/health` reports the deployed commit. CI verifies migrations; the GitHub deploy workflow is a manual fallback. See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

## Troubleshooting

- **"Invalid server environment: …" at startup** - a required variable in `.env.local` is missing or malformed; the error names the variable and rule.
- **Redirect loop on /workspace** - session cookie missing/expired; check `NEON_AUTH_BASE_URL` matches your Neon project and the cookie secret is stable across restarts.
- **`/api/ready` returns 503** - required configuration failed validation; check server logs (values are never printed).

## KPLC tariff monitoring

The authenticated `/api/cron/scan-kplc-tariffs` endpoint automatically publishes
validated StimaTracker base-price schedules. Configure
cron-job.org to run it on the 1st and 16th each month at 06:00 Nairobi time.
See [setup and verification instructions](docs/KPLC_TARIFF_SCANS.md). Check the
last successful run and current prices at `/workspace/electricity-prices`, or run
`npm run cron:kplc:verify`. Monthly adjustments retain their previous dated values
unless a complete dated source table is available; live monthly-source support
is not verified yet. Saved reports keep their original prices. The external job
must be activated separately after deployment.

## Project information

| | |
|---|---|
| Live site | https://stimapulse.com |
| Hosting | Cloudflare Workers |
| Default branch | `main` |
| Repository | Private |

### Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- Drizzle ORM with Neon PostgreSQL
- Neon Auth
- Upstash Redis (rate limits) and QStash (background runs)
- Cloudflare R2 for report artifacts and the page cache
- Sentry, Vitest and Playwright

### Deployment

Production runs on Cloudflare Workers at https://stimapulse.com. Cloudflare Workers Builds builds and deploys every push to `main`; changes only under `.github/` do not start a build. The GitHub workflow `deploy-cloudflare.yml` is a manual fallback (Actions, Run workflow). Runtime secrets are Worker secrets (Settings, Variables and secrets); build-time values are under Settings, Build.

### Contributing and security

- How to set up, test and submit changes: [CONTRIBUTING.md](CONTRIBUTING.md)
- How to report a vulnerability: [SECURITY.md](SECURITY.md)
- Expected behaviour in project spaces: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)

### Licence

No open-source licence has been granted. The code, content and brand assets belong to the project owner and all rights are reserved. Ask the owner before reusing any part of this repository.
