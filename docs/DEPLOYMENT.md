# Deployment: SafariCharge V2

Reviewed 2026-09-14. Live origin: https://energymonitoringdashboard.vercel.app.
The Vercel project is `energymonitoringdashboard`; `main` is the production branch.
Next.js 16.3.5 and Node 24 run the application. See `.env.example` for application configuration and `CURRENT_STATE.md` for feature boundaries.

## Release checks

- `verify`: locked npm install, lint, TypeScript, unit tests, production build and committed migration drift.
- `dependency-audit`: independently fails on high or critical vulnerabilities, including development tooling. It does not suppress findings or prevent other jobs reporting their results.
- `python-optimization`: installs from `uv.lock` with `uv sync --locked`, then runs solver tests.
- `browser-smoke`: validates database isolation, applies committed migrations to the non-production E2E endpoint, checks its ledger and schema, signs in the test member, and checks desktop and mobile routes. Runs against the shared endpoint are serialized. Missing credentials fail; screenshots and error context are retained for seven days on failure. Authentication state files are never uploaded.
- `verify-production-deployment`: on a push to main, polls the public `/api/health` endpoint for the exact full Git commit. It then verifies production's migration ledger and schema. This runs after deployment identity is established, so schema checks do not race Vercel's migration step.

Vercel's build command (`npm run build`) applies migrations, builds Next.js, then seeds. Rehearse migrations on an isolated branch before merging. CI's `build:ci` only builds code and does not mutate production. See `MIGRATIONS.md` for migration history and rollback constraints.

## GitHub Actions secrets

| Secret | Purpose |
|---|---|
| `DATABASE_URL_UNPOOLED` | Production direct Neon URL for read-only checks and to reject E2E endpoint aliases of production |
| `E2E_DATABASE_URL` | Dedicated non-production Neon endpoint; CI derives its direct connection for migrations |
| `NEON_AUTH_BASE_URL` / `NEON_AUTH_COOKIE_SECRET` | Authentication for the dedicated E2E member |
| `E2E_AUTH_EMAIL` / `E2E_AUTH_PASSWORD` | Non-production member credentials |

The E2E identity must have an organization membership in the E2E database. Forks and Dependabot runs cannot assume access to these secrets; a trusted maintainer must validate authenticated coverage before merging. Never run unreviewed fork code with production credentials.

The deployment verifier no longer needs `VERCEL_TOKEN`. `APP_BUILD_SHA` is embedded from Vercel's `VERCEL_GIT_COMMIT_SHA` during the build (or `GITHUB_SHA` in CI). It is public build identity, not a secret. `/api/health` returns `status`, `commit`, and `requestId` with no-store caching. `/api/ready` separately checks configuration and database availability.

## Maintenance

Dependabot opens weekly npm, GitHub Actions and Python uv update PRs. Review updates and require green checks; no workflow can guarantee that new vulnerabilities, service outages or expired credentials will never cause a failure. Do not merge a failing change merely to keep moving.

## Remaining operational boundaries

Billing callbacks and initiation remain disabled until the documented activation gates are met. Scientific validation, real telemetry, queue delivery, provider payments and backup/restore need their own integration acceptance. A passing page smoke test does not certify those external services. See `INTEGRATION_GATES.md` and `VALIDATION.md`.

Pages render at request time because CSP nonces are unique per request. Static HTML cannot safely reuse those nonces. Browser CI uses the production build to catch hydration failures that development mode may hide.

Browser CI runs disposable Redis 7.4 and a pinned serverless-redis-http 0.0.10 adapter. The app uses its normal Upstash SDK and Lua rate limiter; no production limiter bypass or Redis secret is needed. Adapter reference: https://github.com/hiett/serverless-redis-http. The service is confined to the job and discarded afterward.

E2E preparation also seeds the current versioned reference data after schema checks. Existing catalog versions are preserved. Seed failures now fail CI instead of being reported as successful skips. Catalog reads exclude database-only tenancy fields and explicitly prefer organization-specific catalogs over global rows.
