# Deployment — SafariCharge V2

**Status: Executable configuration. Production credential provisioning and staging load validation remain operational steps.**

## Target

Vercel with Next.js 16 and Node 24. The application uses Neon Postgres, Neon Auth, Upstash Redis, Upstash QStash, and optionally private Vercel Blob artifacts.

## Required environment

| Variable | Requirement |
|---|---|
| `NEON_AUTH_BASE_URL` | HTTPS Neon Auth endpoint |
| `NEON_AUTH_COOKIE_SECRET` | At least 32 characters; unique per environment |
| `DATABASE_URL` | Pooled Neon URL for application queries |
| `DATABASE_URL_UNPOOLED` | Direct URL for migrations only |
| `APP_BASE_URL` | Canonical HTTPS origin for job and email URLs |
| `PUBLIC_REGISTRATIONS_ENABLED` | Defaults to `false` — **keep `false` during private rollout**. The app is deliberately invite-only until launch; this flag gates both the public auth UI and the server-side auth gateway. Set to `true` only after WAF/bot rules are in place and you are ready to accept new registrations. See [Remaining operational work](#remaining-operational-work). |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Required together in production; sensitive routes fail closed without them |
| `BACKGROUND_JOBS_MODE` | Set to `qstash` in production |
| `QSTASH_TOKEN` | Job publishing credential |
| `QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY` | Worker verification and overlap rotation |
| `REPORT_ARTIFACTS_MODE` | Set to `blob` for private asynchronous JSON artifacts, or `dynamic` for on-demand export only |
| `BLOB_READ_WRITE_TOKEN` | Required when report artifact mode is `blob` |

The environment schema rejects partial Redis credentials and incomplete QStash/Blob modes without echoing secret values.

## Checks

- Liveness: `GET /api/health` returns 200.
- Readiness: `GET /api/ready` returns 200 only when required application dependencies pass.
- Worker routes reject missing or invalid QStash signatures.
- Production abuse-sensitive endpoints return 503, not an unprotected response, when shared rate limiting is unavailable.

## Release process

1. Run lint, typecheck, tests, security audit, build, and migration-drift checks.
2. Apply committed expand/contract database migrations with the unpooled URL.
   Run `DATABASE_URL_UNPOOLED=<target> npm run db:check` first — it blocks
   the deploy when the target database is behind the repo's migrations (CI
   enforces the same check on every push/PR). Full local/production steps
   and rollback notes: [docs/MIGRATIONS.md](./MIGRATIONS.md).
3. Deploy to preview with staging Neon, Redis, QStash, and Blob resources.
   After each push to main, CI's `verify-production-deployment` job confirms
   the production deployment runs the exact pushed commit and is READY
   (`npm run deploy:verify`, needs the `VERCEL_TOKEN` repo secret). A push
   is only "green" once production is running it.
4. Exercise sign-in limits, authoritative queue delivery, cancellation/idempotency, artifact generation, and cross-org download denial.
5. Promote to production and monitor readiness, QStash retries/DLQ, Redis errors, Blob failures, and application logs.
6. Roll back by redeploying the previous build; compatible migrations preserve the rollback window.

## CI gates and secrets

The CI workflow (`ci.yml`) enforces three production-facing gates that
require repo secrets (GitHub > Settings > Secrets > Actions):

- `DATABASE_URL_UNPOOLED` - the deploy-target Neon unpooled URL. `db:check`
  fails a push when the target database lacks the repo's migrations, and
  `db:schema-check` fails when its schema drifts from the latest snapshot.
- `VERCEL_TOKEN` - a Vercel access token (Account > Settings > Tokens).
  `verify-production-deployment` fails a push until Vercel production runs
  the exact pushed commit and is READY.

Both are fail-closed: a missing secret fails CI with a clear message rather
than skipping the gate.

## Remaining operational work

- Provision QStash, Upstash Redis, and optional Vercel Blob through the Vercel Marketplace and sync environment variables.
- Run queue, rate-limit, artifact-download, load, and backup/restore drills in staging.
- Attach structured logs to an error-tracking sink.
- Add provider bot/WAF rules and set `PUBLIC_REGISTRATIONS_ENABLED=true` when ready to open registrations.
