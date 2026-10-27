# Current implementation state

Last reviewed: 2026-10-27. This document is the current operational snapshot. Migration plans, continuation briefs, and audits are historical records unless this page links to them for an active constraint.

Recent additions: customer organizational grouping (each customer holds their projects with calmer workspace navigation), marketing launch kit (brand film, soundtrack, 102s tour video, social cards, and flyer), and security hardening (Zod 4.6.7 dependency upgrade resolving GHSA-mrhx-c7xc-m3w5, clean ESLint and release audit).

Draft-protection candidate: the assessment editor now includes personal autosave/recovery, conflict and retry feedback, inline form errors, and automatic refresh while calculations run. Deployment requires migration `0031_assessment_drafts` and staging acceptance; see [ASSESSMENT_DRAFT_ROLLOUT.md](./ASSESSMENT_DRAFT_ROLLOUT.md). This records implementation, not live rollout completion.

## Product capabilities

- The authenticated workspace covers planning, versioned scenarios, deterministic previews, authoritative persisted runs, engineering reports, proposals, decisions, procurement, water assets, and telemetry reconciliation.
- Organization-scoped authorization and organization switching are implemented. Privileged operations retain audit evidence.
- The calculation domain includes annual simulation, storage and EV dispatch, demand charges, export settlement, project finance, optimization, equipment sizing, measured-load ingestion, and governed tariff and equipment data.
- Password recovery, accessible public navigation, improved public and workspace UX (WCAG 2.1 AA target), extended assessment request intake via contact form, locale-aware currency output, nonce-based script CSP, public browser coverage, and required authenticated CI coverage are implemented.
- **Calculation Engine:** Deterministic core is fully typed (`src/domain/`). PV, battery, load, and inverter boundaries are rigid and tested.
- **Data Persistence:** Drizzle schemas are implemented across Phase 1 modules (Tenancy, Sites, Planning, Regional, Operations, Engagement, Decisions).
- **Client Workspace:** Next.js App Router UI is built for Scenario generation, Financial modeling, and Project planning.

### Commercial & Workspace Features (Completed)
- **Marketing Site & Contact Flow:** Responsive, with labeled controls and keyboard smoke coverage; WCAG 2.1 AA remains an audit target. Contact inquiries are validated and stored by the API.
- **Secure File Uploads:** Vercel Blob is integrated with strict RBAC restrictions and background QStash malware scanning. 
- **Workspace Identity & Auto-Join:** Workspace access is resolved through organization memberships and an active organization. A shared email domain does not authorize membership; domain-based auto-join is refused. Organization switching requires a verified membership.
- **External Supplier Exchange Portal:** RFQ procurement is online. Clients generate one-time-disclosed links backed by hashed invitation tokens. Suppliers must sign in with the verified invited address before submitting a validated, idempotent bid. Postgres Row-Level Security (RLS) isolates supplier quotes, and signed QStash jobs handle reminder emails in production.

### Public site and content (operational on stimapulse.com)
- **Domain and search:** the public site runs on stimapulse.com and is verified in Google Search Console. `/sitemap.xml` lists every public page, all 47 county pages and every article (each with its own `lastModified`), and `/llms.txt` summarises the site for AI crawlers.
- **Free solar calculator** (`/tools/solar-calculator`): sizes panels, inverter, battery and EV charging from a KPLC bill using the reviewed all-in tariff rates and Kenya's monthly solar resource.
- **Solar by county** (`/solar`, `/solar/[county]`): monthly sun hours from NASA POWER for each of the 47 counties, with a clearly labelled national fallback.
- **Articles** (`/articles`, RSS at `/articles/feed.xml`): 15 planning articles on solar, storage, EV charging, tariffs and sector use cases (merged from 31 on 2026-10-17; retired slugs redirect permanently, see `src/features/marketing/articles/retired.ts`), rendered from a small safe Markdown subset with link and length tests. Each public page has a generated share image under `/og/`.
- **Reviewed reference data:** KPLC tariffs (`src/domain/tariffs.ts`) and EPRA maximum Nairobi pump prices by monthly cycle (`src/domain/fuel-prices.ts`) are shown on `/kenya-electricity-tariffs`. The planner prefills the generator fuel price for Kenyan plans from the latest EPRA diesel price.
- **Monthly data upkeep:** a scheduled task runs on the 15th of each month to prepare a draft PR with the new EPRA pump prices and the KPLC pass-through surcharges, and the article figures that depend on them. Each update is reviewed and merged by the owner; nothing is published unreviewed.

### Known operational blockers
- **GitHub Actions is blocked by account billing.** Every CI job fails within seconds without output, and the protected Database release workflow cannot run. Until billing is restored, changes are verified locally (lint, typecheck, full Vitest suite, production build) before merge, and new migrations cannot be applied through the workflow (they can be applied from a local checkout instead; see MIGRATIONS.md).
- **Production database is current.** Neon project `odd-scene-22777380`, branch `production` (`br-noisy-surf-awwdoy3r`, endpoint `ep-shiny-breeze-awzuydzm`). On 2026-10-17 `npm run db:check` showed all 39 migrations applied (latest `0038_launch_private_records`) and `npm run db:schema-check` was clean (55 tables). No migrations are pending; new ones still go through the rehearsal checklist.

### Remaining Work for Commercial Launch
- **Billing, Subscriptions & Entitlements:** Integration with Stripe / MPESA to monetize report generation and simulation runs.
- **Production Data Telemetry:** Finalizing webhooks to ingest live sensor data from deployed hardware, and hooking up the Python endpoints for scientific validation.

These items are intentionally fail-closed. The repository does not simulate a commercially active payment, telemetry, or validation provider when the required contracts, credentials, and operational owners are absent.

- Reports include engineering charts, quotation composition, solar-resource sensitivity, full-term cash flows and printable supporting tables. Formula review and limitations: [PROPOSAL_CALCULATION_REVIEW.md](./PROPOSAL_CALCULATION_REVIEW.md).

## Verification boundary

- Vitest covers domain, security, configuration, migration, and feature behavior. Database integration tests remain gated by `TEST_DATABASE_URL`.
- Playwright covers public desktop and mobile behavior on every CI run. Authenticated tests accept either a pre-generated `E2E_AUTH_STORAGE_STATE` or non-production `E2E_AUTH_EMAIL` and `E2E_AUTH_PASSWORD` credentials that generate state during the run.
- CI runs lint, type checking, unit tests, dependency audit, production build, migration drift checks, Python solver tests, browser tests, and production-deployment identity verification.
- The Python dispatch reference verifies explicit 15, 30, and 60-minute power-to-energy handling (six test fixtures) and returns reproducible dispatch evidence including request hash and model version. Independent pvlib or SAM comparison, deployed load testing, and real measured-site calibration remain validation gaps. See [VALIDATION.md](./VALIDATION.md).
- Business-journey telemetry events are emitted via the structured logger for plan save, authoritative run requested/dispatched/succeeded/failed, report access, and external-service unavailability. Events carry org-safe correlation IDs (organizationId, runId, scenarioId) and no personal data.
- Authenticated E2E tests support an `E2E_REQUIRE_AUTH=true` CI mode that fails clearly when auth credentials are absent, rather than silently skipping. Without that flag, tests skip when unconfigured (honest local-dev behavior).

## External activation gates

Repository code cannot complete the following work without product owners, approved data, credentials, or deployed infrastructure:

1. Complete tariff sources approved for the first production market (Kenya EPRA 2026/2027 Gazette schedules active in domain).
2. Deploy and operate forecasting, optimization, and scientific-validation services.

3. Select and authorize a real telemetry provider.
4. Agree supplier participation, attachment handling, retention, and commercial terms.
5. Define plan entitlements, pricing, taxation, refunds, and a payment provider.

All Stripe and M-Pesa initiation and callback routes return HTTP 503 until the
fifth gate includes provider callback authentication, payment idempotency,
reconciliation, and transactional entitlement rules. No disabled billing route
is permitted to mutate payment or organization state.

The exact acceptance requirements are maintained in [INTEGRATION_GATES.md](./INTEGRATION_GATES.md).

## Immediate engineering priorities

1. Keep the configured E2E identity and isolated database available. CI migrates and checks that database before authenticated tests; missing configuration fails explicitly. See [DEPLOYMENT.md](./DEPLOYMENT.md).
2. Independent pvlib/SAM numerical comparison: the Python dispatch harness is complete for LP behavior. A pvlib comparison requires an owner decision on the Python service hosting milestone (see VALIDATION.md — deferred section).
3. Continue reducing churn in the Plan, Simulation, Decisions, and global-style surfaces through bounded, behavior-preserving extraction. Project-document presentation is now isolated from Plan state orchestration; further extraction should follow the same feature-owned pattern.
4. Keep this snapshot current whenever a capability crosses between planned, implemented, and operational.

## Local verification

Run `npm run doctor` first. It reports configuration names and status without printing secrets. Before committing, run:

```bash
npm run lint
npm run typecheck
npm test
npm run build:ci
npm run test:e2e
```

Authenticated browser tests can use either:

```bash
E2E_AUTH_STORAGE_STATE=/absolute/path/to/member.json npm run test:e2e
```

or a dedicated non-production test member:

```bash
E2E_AUTH_EMAIL=e2e@example.test E2E_AUTH_PASSWORD='test-only-password' npm run test:e2e
```

Never use production credentials or a production database for browser automation.

Urgent security remediation and rollout evidence: [SECURITY_HARDENING.md](./SECURITY_HARDENING.md).


Production readiness candidate: see [implementation and rollout](PRODUCTION_READINESS_IMPLEMENTATION.md) and [detailed plan](PRODUCTION_READINESS_PLAN.md). Candidate changes are on `test,ci`. Apply pending migrations before deploying the candidate; builds no longer apply migrations or seeds. Live provider acceptance is outstanding.
