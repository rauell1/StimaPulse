# Deployment — SafariCharge V2

**Status: Proposed guidance.** The repository contains a `.vercel/project.json` link but no verified production deployment configuration. Nothing below has been exercised against production.

## Target

Vercel (Next.js 16, Fluid Compute defaults). Any Node 24-capable host works; only the health-check paths and env vars below are assumed.

## Environment

Set in the hosting provider (never committed):

| Variable | Environments | Notes |
|---|---|---|
| `NEON_AUTH_BASE_URL` | all | https URL; validated at startup |
| `NEON_AUTH_COOKIE_SECRET` | all, unique per environment | ≥ 32 chars; rotate by overlap-deploying |
| `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | when persistence lands | pooled for app, unpooled for migrations |

Startup fails loudly on invalid config (`src/lib/config/env.ts`) — a bad deploy is caught at boot, and `/api/ready` reports 503.

## Checks

- Liveness: `GET /api/health` → 200.
- Readiness: `GET /api/ready` → 200 only with valid required config; 503 otherwise. Reports check names and pass/fail only.

## Release process (recommended)

1. CI gate: `npm run lint && npm run typecheck && npm test && npm run build` — all must pass.
2. Preview deployment per PR; verify sign-in flow against a staging Neon Auth project (never production credentials).
3. Promote to production; watch `/api/ready` and error rates.
4. Rollback = redeploy previous build (instant on Vercel). Database expand/contract migrations keep old code compatible during rollback windows.

## Not yet configured (Deferred/Blocked)

- CI pipeline definition (choose GitHub Actions or Vercel checks).
- Error tracking (Sentry or similar) — logger is structured JSON, ready for a sink.
- Distributed rate-limit store (Upstash Redis) — required before abuse-sensitive endpoints ship.
- Backup/restore drill — depends on database adoption (see DATABASE_DESIGN.md).
