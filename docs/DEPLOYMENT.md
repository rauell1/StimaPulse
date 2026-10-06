# Deployment: StimaPulse V2

Reviewed 2026-10-06. Live origin: https://energymonitoringdashboard.vercel.app.
The Vercel project is `energymonitoringdashboard`; `main` is the production branch.
Next.js 16.3.8 and Node 24 run the application. See `.env.example` for application configuration and `CURRENT_STATE.md` for feature boundaries.

## Release checks

- `verify`: locked npm install, lint, TypeScript, unit tests, scan-worker and Blob-backup script tests (`npm run test:scripts`), production build and committed migration drift.
- `dependency-audit`: fails on every production high or critical vulnerability and on unexpected tooling findings. The single published-but-unpatched Next lint-tooling advisory has a narrow exception that expires on 30 November 2026.
- `python-optimization`: installs from `uv.lock` with `uv sync --locked`, then runs solver tests.
- `browser-smoke`: runs all public desktop/mobile tests against a production build on every PR, including Dependabot and forks. It uses inert configuration and requires no secrets or shared database.
- `authenticated-browser`: on trusted same-repository PRs, main pushes and maintainer dispatches, validates database isolation, applies migrations and seeds reference data, checks schema, signs in the test member, and runs the complete browser suite. The shared database queue uses `queue: max` so separate pending PRs do not cancel each other. Missing credentials fail. Both browser jobs retain failure screenshots/error context for seven days; authentication state is never uploaded.
- `verify-production-deployment`: on a push to main, polls the public `/api/health` endpoint for the exact full Git commit. It then verifies production's migration ledger and schema. This runs after deployment identity is established, so schema checks do not race Vercel's migration step.

All builds compile application code only. They never migrate or seed a database. Rehearse migrations on an isolated branch, then run the protected **Database release** workflow on `main` before deploying application code that needs them. Seeding remains a separate explicit operation. See `MIGRATIONS.md` for migration history and rollback constraints.

Normal production deployment comes from Vercel's `main` integration. If that integration stops receiving Git events, reconnect it and run **Production redeploy** from GitHub Actions on `main`. That protected workflow verifies the production migration ledger and schema, calls the configured `VERCEL_DEPLOY_HOOK_URL`, then waits for `/api/health` to report the exact commit. Store the hook only as a secret in the `production-deployment` GitHub environment and require reviewers there. A successful hook response alone is not deployment evidence.

## GitHub Actions secrets

| Secret | Purpose |
|---|---|
| `DATABASE_URL_UNPOOLED` | Production direct Neon URL for read-only checks and to reject E2E endpoint aliases of production |
| `VERCEL_DEPLOY_HOOK_URL` | Vercel production deploy hook used only by the protected `production-deployment` environment |
| `E2E_DATABASE_URL` | Dedicated non-production Neon endpoint; CI derives its direct connection for migrations |
| `NEON_AUTH_BASE_URL` / `NEON_AUTH_COOKIE_SECRET` | Authentication for the dedicated E2E member |
| `E2E_AUTH_EMAIL` / `E2E_AUTH_PASSWORD` | Non-production member credentials |

The E2E identity must have an organization membership in the E2E database. Dependabot and fork PR events run the public gate, while `authenticated-browser` is explicitly skipped because Actions secrets are unavailable. Before merging, review the exact revision and use **Actions > CI > Run workflow** on the reviewed same-repository branch to require authenticated coverage. For forks, first bring the reviewed revision onto a maintainer branch. A rerun of the original Dependabot event still lacks Actions secrets. Do not use `pull_request_target` to execute unreviewed PR code with credentials, or copy production credentials into Dependabot secrets.

The deployment verifier no longer needs `VERCEL_TOKEN`. `APP_BUILD_SHA` is embedded from Vercel's `VERCEL_GIT_COMMIT_SHA` during the build (or `GITHUB_SHA` in CI). It is public build identity, not a secret. `/api/health` returns `status`, `commit`, and `requestId` with no-store caching. `/api/ready` separately checks configuration and database availability.

## Maintenance

Dependabot opens weekly npm, GitHub Actions and Python uv update PRs. Review updates and require green checks; no workflow can guarantee that new vulnerabilities, service outages or expired credentials will never cause a failure. Do not merge a failing change merely to keep moving.

Security overrides must preserve dependency API compatibility. Patched Sharp and source-map-js releases are pinned until their parents adopt them. The `brace-expansion@^1.1.7` override patches legacy consumers within major version 1; modern minimatch consumers must retain their own compatible major version. A global version-1 override breaks ESLint 10's named `expand` import.

React, React DOM and their type packages are grouped so the runtime pair stays aligned. ESLint major updates are temporarily excluded: the current `eslint-plugin-react`, `eslint-plugin-import` and `eslint-plugin-jsx-a11y` peer ranges stop at ESLint 9. Keep ESLint 9 until those plugins support the next major; security and minor/patch updates remain enabled.

## Remaining operational boundaries

Billing callbacks and initiation remain disabled until the documented activation gates are met. Scientific validation, real telemetry, queue delivery, provider payments and backup/restore need their own integration acceptance. A passing page smoke test does not certify those external services. See `INTEGRATION_GATES.md` and `VALIDATION.md`.

Pages render at request time because CSP nonces are unique per request. Static HTML cannot safely reuse those nonces. Browser CI uses the production build to catch hydration failures that development mode may hide.

Browser CI runs disposable Redis 7.4 and a pinned serverless-redis-http 0.0.10 adapter. The app uses its normal Upstash SDK and Lua rate limiter; no production limiter bypass or Redis secret is needed. Adapter reference: https://github.com/hiett/serverless-redis-http. The service is confined to the job and discarded afterward. `@upstash/ratelimit` 2.1+ marks its Lua scripts with the Upstash-only `allow-key-locking` flag, which open-source Redis rejects; `scripts/ci/redis-flag-shim.mjs` (CI only) strips that flag in front of the adapter, and a CI step runs the real sliding-window limiter through it before browser tests. Before this, sign-in returned 503 in CI and, until a2f21d9, the auth setup silently skipped instead of failing.

E2E preparation also seeds the current versioned reference data after schema checks. Existing catalog versions are preserved. Seed failures now fail CI instead of being reported as successful skips. Catalog reads exclude database-only tenancy fields and explicitly prefer organization-specific catalogs over global rows.
