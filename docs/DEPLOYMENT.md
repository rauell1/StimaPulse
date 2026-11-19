# Deployment: StimaPulse V2

Reviewed 2026-10-14; hosting moved to Cloudflare Workers in November 2026 (see below). Live origin: https://stimapulse.com.
The Cloudflare Worker is `stimapulse` (previously the Vercel project `energymonitoringdashboard`); `main` is the production branch.
Next.js 16.3.8 and Node 24 run the application. See `.env.example` for application configuration and `CURRENT_STATE.md` for feature boundaries.

## Release checks

- `verify`: locked npm install, lint, TypeScript, unit tests, scan-worker and Blob-backup script tests (`npm run test:scripts`), production build and committed migration drift.
- `dependency-audit`: fails on every high or critical vulnerability in production or development dependencies. There are no exceptions.
- `python-optimization`: installs from `uv.lock` with `uv sync --locked`, then runs solver tests.
- `browser-smoke`: runs all public desktop/mobile tests against a production build on every PR, including Dependabot and forks. It uses inert configuration and requires no secrets or shared database.
- `authenticated-browser`: on trusted same-repository PRs, main pushes and maintainer dispatches, validates database isolation, applies migrations and seeds reference data, checks schema, signs in the test member, and runs the complete browser suite. The shared database queue uses `queue: max` so separate pending PRs do not cancel each other. Missing credentials fail. Both browser jobs retain failure screenshots/error context for seven days; authentication state is never uploaded.
- `verify-production-deployment`: on a push to main, polls the public `/api/health` endpoint for the exact full Git commit. It then verifies production's migration ledger and schema. This runs after deployment identity is established, so schema checks do not race the deployment.

All builds compile application code only. They never migrate or seed a database. Rehearse migrations on an isolated branch, then run the protected **Database release** workflow on `main` before deploying application code that needs them. Seeding remains a separate explicit operation. See `MIGRATIONS.md` for migration history and rollback constraints.

Normal production deployment comes from Cloudflare Workers Builds on every push to `main`; **Deploy to Cloudflare** (`.github/workflows/deploy-cloudflare.yml`) is a manual fallback.

**Deploy gate.** `npm run build` runs `scripts/cloudflare/prebuild-checks.mjs` first (the npm `prebuild` step). On Workers Builds (detected by `WORKERS_CI` or `WORKERS_CI_COMMIT_SHA`) it runs lint (cached in `.next/cache/eslint/` between builds), the dash check and the unit tests on every core, and a failure stops the build, so production keeps the last good deploy. There is no separate typecheck: `next build` type-checks the project and fails on any type error. This works whatever build command the dashboard uses, because the OpenNext build always calls `npm run build`. Local builds skip it; run it by hand with `PREBUILD_CHECKS=1 node scripts/cloudflare/prebuild-checks.mjs`. For an urgent fix, set the build variable `SKIP_PREBUILD_CHECKS=1` in the Cloudflare dashboard and remove it afterwards. Browser and database tests are not part of the gate; they run only in GitHub CI.

**Production redeploy** is the protected manual path: it verifies the production migration ledger and schema, builds and deploys the same commit with Wrangler, then waits for `/api/health` to report the exact commit. A successful deploy command alone is not deployment evidence.

## Cloudflare Workers hosting

The app is built with the OpenNext Cloudflare adapter (`npm run cf:build`; config in `open-next.config.ts` and `wrangler.jsonc`). Differences from Vercel:

- `cloudflare-worker.ts` wraps the generated worker. It registers the resvg WebAssembly module, the PDF.js worker and a DOMMatrix implementation, which the Next.js server bundle cannot import itself on Workers, and it refuses public requests for `/_bundled/*`.
- Report figures and organization logos are drawn as SVG and rasterised with resvg (`src/lib/reports/rasterize.ts`) instead of the native `@napi-rs/canvas` and `sharp`, which cannot run on Workers. Measured output matches the native renderers, at similar speed.
- Files the server reads at runtime (export and Open Graph fonts, video templates) are copied to `public/_bundled` at build time (`scripts/cloudflare/copy-bundled-files.mjs`) and read through the assets binding (`src/lib/runtime/bundled-file.ts`). Add new runtime files to both lists.
- PDF text extraction loads pdf-parse through `src/lib/ai/pdf-runtime.ts`.
- Smart Placement runs the Worker near Neon rather than near each visitor; the CPU limit is raised to five minutes for uploads, extraction and exports.
- The Worker is about 57 MiB uncompressed against Cloudflare's 64 MiB limit. Check `npx wrangler deploy --dry-run` when adding large dependencies.
- Files are stored in Neon object storage (S3-compatible), bucket `stimapulse-files` in the `rauell-file-storage` project, through `src/lib/storage/object-storage.ts`. Set `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `OBJECT_STORAGE_BUCKET`. The same code works with Cloudflare R2 later by changing those values.
- `src/lib/storage/blob-compat.ts` keeps the Vercel Blob `get`/`put`/`del` interface. When object storage is configured, uploads go through `/api/uploads/direct` (same checks as before) instead of the Blob client upload, and reads fall back to Vercel Blob for files not copied yet while `BLOB_READ_WRITE_TOKEN` is set. Without the object storage variables the app uses Vercel Blob as before. To copy the files still in Blob, call `POST /api/operations/copy-from-blob?offset=0&limit=25` with `Authorization: Bearer $CRON_SECRET` (and `BLOB_READ_WRITE_TOKEN` set on the Worker), repeating with the returned `nextOffset` until it is null; keys stay the same, so no database change is needed.

Runtime configuration is set as Worker secrets (`npx wrangler secret put NAME` or the Cloudflare dashboard), using the variables in `.env.example`. Local check: `npm run cf:preview` with the variables in `.dev.vars`.

## GitHub Actions secrets

| Secret | Purpose |
|---|---|
| `DATABASE_URL_UNPOOLED` | Production direct Neon URL for read-only checks and to reject E2E endpoint aliases of production |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | Wrangler deploys from **Deploy to Cloudflare** and **Production redeploy** |
| `DATABASE_URL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SENTRY_AUTH_TOKEN` | Build-time values for the Cloudflare build (the Worker reads its own runtime secrets) |
| `E2E_DATABASE_URL` | Dedicated non-production Neon endpoint; CI derives its direct connection for migrations |
| `NEON_AUTH_BASE_URL` / `NEON_AUTH_COOKIE_SECRET` | Authentication for the dedicated E2E member |
| `E2E_AUTH_EMAIL` / `E2E_AUTH_PASSWORD` | Non-production member credentials |

The E2E identity must have an organization membership in the E2E database. Dependabot and fork PR events run the public gate, while `authenticated-browser` is explicitly skipped because Actions secrets are unavailable. Before merging, review the exact revision and use **Actions > CI > Run workflow** on the reviewed same-repository branch to require authenticated coverage. For forks, first bring the reviewed revision onto a maintainer branch. A rerun of the original Dependabot event still lacks Actions secrets. Do not use `pull_request_target` to execute unreviewed PR code with credentials, or copy production credentials into Dependabot secrets.

The deployment verifier no longer needs `VERCEL_TOKEN`. `APP_BUILD_SHA` is embedded from `GITHUB_SHA` during the Cloudflare build (or Vercel's `VERCEL_GIT_COMMIT_SHA` on Vercel). It is public build identity, not a secret. `/api/health` returns `status`, `commit`, and `requestId` with no-store caching. `/api/ready` separately checks configuration and database availability.

## Maintenance

Dependabot opens weekly npm, GitHub Actions and Python uv update PRs. Review updates and require green checks; no workflow can guarantee that new vulnerabilities, service outages or expired credentials will never cause a failure. Do not merge a failing change merely to keep moving.

Security overrides must preserve dependency API compatibility. Patched Sharp and source-map-js releases are pinned until their parents adopt them. The `brace-expansion@^1.1.7` override patches legacy consumers within major version 1; modern minimatch consumers must retain their own compatible major version. A global version-1 override breaks ESLint 10's named `expand` import.

React, React DOM and their type packages are grouped so the runtime pair stays aligned. ESLint major updates are temporarily excluded: the current `eslint-plugin-react`, `eslint-plugin-import` and `eslint-plugin-jsx-a11y` peer ranges stop at ESLint 9. Keep ESLint 9 until those plugins support the next major; security and minor/patch updates remain enabled.

## Remaining operational boundaries

Billing callbacks and initiation remain disabled until the documented activation gates are met. Scientific validation, real telemetry, queue delivery, provider payments and backup/restore need their own integration acceptance. A passing page smoke test does not certify those external services. See `INTEGRATION_GATES.md` and `VALIDATION.md`.

Pages render at request time because CSP nonces are unique per request. Static HTML cannot safely reuse those nonces. Browser CI uses the production build to catch hydration failures that development mode may hide.

Browser CI runs disposable Redis 7.4 and a pinned serverless-redis-http 0.0.10 adapter. The app uses its normal Upstash SDK and Lua rate limiter; no production limiter bypass or Redis secret is needed. Adapter reference: https://github.com/hiett/serverless-redis-http. The service is confined to the job and discarded afterward. `@upstash/ratelimit` 2.1+ marks its Lua scripts with the Upstash-only `allow-key-locking` flag, which open-source Redis rejects; `scripts/ci/redis-flag-shim.mjs` (CI only) strips that flag in front of the adapter, and a CI step runs the real sliding-window limiter through it before browser tests. Before this, sign-in returned 503 in CI and, until a2f21d9, the auth setup silently skipped instead of failing.

E2E preparation also seeds the current versioned reference data after schema checks. Existing catalog versions are preserved. Seed failures now fail CI instead of being reported as successful skips. Catalog reads exclude database-only tenancy fields and explicitly prefer organization-specific catalogs over global rows.
