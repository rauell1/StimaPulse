# Production Readiness Audit — SafariCharge V2

> Historical record. For the current deployed architecture, CI and release procedure, use [CURRENT_STATE.md](./CURRENT_STATE.md) and [DEPLOYMENT.md](./DEPLOYMENT.md). Version numbers and test counts below describe the original review.

Audit date: 2026-07-17. All findings are grounded in the repository at commit `83e220c` and verified against the working tree after remediation.

Status labels: **Implemented** · **Partially implemented** · **Proposed** · **Deferred** · **Blocked**.

## 1. Baseline (before changes)

| Check | Result |
|---|---|
| `git status --short` | clean |
| `git log --oneline` | 2 commits (`83e220c`, `6bbf657`) |
| `npm run lint` | pass |
| `npx tsc --noEmit` | pass |
| `npm run build` | pass — routes `/`, `/_not-found`, `/api/auth/[...path]`, `/auth/sign-in`, `/workspace` |

The repository was a small early foundation: 12 first-party source files, marketing page, Neon Auth sign-in, protected workspace shell. No database, no application APIs beyond auth, no tests, no docs directory.

## 2. Key issues found

### Critical
- None. The auth boundary (server-side session check + proxy middleware) was already sound.

### High
1. **No environment validation shape** — `src/lib/auth.ts` checked presence but not validity (URL format, secret length ≥ 32 required by the SDK). A 10-char secret would deploy and fail subtly. → **Implemented**: `src/lib/config/env.ts` (zod, startup-time, never echoes values), tested.
2. **Auth form had no error containment** — no `try/catch`; a network failure during `signIn.email` produced an unhandled rejection and a stuck "Please wait…" button. → **Implemented**: full rewrite at `src/features/authentication/components/auth-form.tsx`.
3. **No security headers** — no HSTS, nosniff, referrer, permissions, or frame protection. → **Implemented** in `next.config.ts`. Full nonce-based CSP **Deferred** (see THREAT_MODEL.md T4).
4. **No error boundaries** — any render error produced the default Next.js failure screen. → **Implemented**: `src/app/error.tsx`, `global-error.tsx`, `not-found.tsx`.

### Medium
5. **No input validation on credentials** — only HTML `required`/`minLength`. → **Implemented**: zod schemas with email normalization (`src/features/authentication/schemas/credentials.ts`), tested.
6. **No health/readiness endpoints** → **Implemented**: `/api/health`, `/api/ready` (config-validity check; no secrets or topology exposed).
7. **No structured logging or redaction** → **Implemented**: `src/lib/observability/logger.ts` + `redact.ts`; Neon Auth SDK logs routed through it in `src/lib/auth.ts`.
8. **Landing-page demo figures unlabeled** — "48 kWp / 84% / 5.8 yr" could be mistaken for calculated output, violating blueprint rule 4. → **Implemented**: figures moved to `src/features/marketing/content.ts` marked as demonstration fixtures; card label changed to "Illustrative example".
9. **No tests at all** → **Implemented**: vitest, 27 tests across env validation, redirect safety, redaction, credential schemas, rate-limit policy.

### Low
10. **Workspace step-1 button did nothing on click** → **Implemented**: honest disabled state with "Coming in the next milestone".
11. **Sign-out button had no pending state** and could double-fire → **Implemented**: pending guard.
12. **`X-Powered-By` header leaked framework** → **Implemented**: `poweredByHeader: false`.
13. **`.gitignore` duplicates** (`.vercel`, `.env*` listed twice) — harmless; left as-is.

## 3. Dead code and deletion report

| Path / symbol | Evidence | Action |
|---|---|---|
| `src/app/auth/sign-in/auth-form.tsx` | Superseded by feature-module rewrite; single importer updated | **Deleted** |
| `public/next.svg`, `vercel.svg`, `file.svg`, `globe.svg`, `window.svg` | No references in any source file (`grep` across src/) — create-next-app leftovers. Public assets can be hot-linked externally, but nothing in this product's history suggests that. | **Deleted** (low risk; recoverable from git) |
| `tsconfig.tsbuildinfo` (tracked?) | Generated file; already gitignored via `*.tsbuildinfo` | Not tracked — no action |
| Dead CSS | Every selector in `globals.css` matched against JSX class usage; all in use. `.auth-*` selectors still used by the relocated form | None deleted |
| Unused imports/vars | lint (`eslint-config-next` + TS) reports none | None |

## 4. Structure: current vs. improved

Before: everything under `src/app` + a flat `src/lib`.

After (implemented):

```text
src/
  app/                      routes only (pages, route handlers, boundaries)
    api/auth/[...path]/     Neon Auth handler
    api/health/             liveness
    api/ready/              readiness
    auth/sign-in/           page (imports feature component)
    workspace/              protected shell
    error.tsx / global-error.tsx / not-found.tsx
  features/
    authentication/
      components/auth-form.tsx
      schemas/credentials.ts (+ tests)
    marketing/content.ts    demo fixtures, explicitly labeled
  lib/
    api/responses.ts        consistent error envelope + request ids
    config/env.ts           typed startup env validation
    observability/          logger + redaction
    security/               redirect safety, rate-limit policy
  proxy.ts                  route protection (Next 16 proxy convention)
```

Deliberately **not** done: no empty `services.ts`/`types.ts`/`utils.ts` placeholders; marketing/workspace pages stay in `app/` because they are single-file routes with no shared components yet; no monorepo (blueprint forbids it until a shared package exists); `globals.css` kept as one file — at 115 lines it is below the threshold where splitting pays for the extra indirection (**Deferred**: split into tokens/marketing/auth/workspace layers when the workspace features land).

## 5. Hardcoded-value classification

| Value | Where | Classification | Action |
|---|---|---|---|
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` | env | Secret/config env vars | Validated in `env.ts`; documented in `.env.example` |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `VERCEL_OIDC_TOKEN` | `.env.local` only | Reserved / platform-managed | Documented, not read by code |
| 48 kWp, 92 kWh, 84%, 67%, 5.8 yr, "shift 18 kWh…" | landing page | **Demonstration fixture** | Moved to `features/marketing/content.ts`, labeled illustrative |
| Color values (`--ink`, `--acid`, …) | `globals.css` `:root` | Design tokens | Already centralized; kept |
| `loginUrl: "/auth/sign-in"`, `/workspace` fallback | proxy/redirect | Route constants (product URLs) | Remain local — they are the contract |
| Password 8–128 chars | credentials schema | Domain constant mirroring Better Auth default | Named constants, commented |
| Rate-limit numbers | none shipped | — | Policy interface only; numbers set when wired to a real store |
| No `NEXT_PUBLIC_*` variables exist | — | — | Verified: no secret can leak via client env |

## 6. Scalability: top failure modes at ~10,000 users

See docs/SCALABILITY.md for the full analysis (expensive optimization runs, auth endpoint abuse, connection exhaustion, unbounded queries, synchronous report generation).

## 7. Implementation-status matrix

| Requirement | Status | Evidence / files | Verification | Remaining work |
|---|---|---|---|---|
| Dead-code removal | Implemented | §3; old form + 5 unused SVGs deleted | lint/build pass | — |
| Feature-based structure | Implemented (scoped) | §4 | build pass | Grow as features land |
| Hardcoded-value extraction | Implemented | §5 | tests + build | — |
| Naming standardization | Implemented | No vague names found post-refactor | review | — |
| Scalability | Proposed | docs/SCALABILITY.md | design review | Load test once APIs exist |
| Worst-file rewrite | Implemented | auth-form.tsx rewrite | lint/tsc/tests | — |
| README | Implemented | README.md | review | — |
| Rate limiting | Implemented | DB-backed per-org quota plus Upstash Redis sliding windows; sensitive production routes fail closed | unit tests + staged HTTP 429/503 checks | Provider bot/WAF tuning |
| Input validation | Implemented | credentials + env schemas | 27 unit tests | Extend to future APIs |
| Session security | Implemented (provider) | HttpOnly/Secure/SameSite=Strict verified in `@neondatabase/auth` 0.4.2 source | package inspection | Re-verify on SDK upgrades |
| CORS | Implemented (by omission) | No CORS middleware added; same-origin only | header check | Route-specific allowlist only if a cross-origin client appears |
| RBAC | Implemented | `lib/authz/policy.ts` central `can()`, 24 actions × 4 roles; enforced in every action/route | exhaustive grant-table tests + live isolation test | Postgres RLS as second layer |
| Webhook verification | Deferred | THREAT_MODEL.md T10 pattern | — | Blocked: no webhook provider exists |
| Secret handling | Implemented | env validation, redaction, `.env.example`, no NEXT_PUBLIC secrets | tests | — |
| Database indexing | Implemented | 19 indexes in committed migrations (worker queue, idempotency, access paths) | applied + verified on Neon | Revisit with real query stats |
| Pagination | Implemented | cursor pagination on scenario list (`features/workspace/pagination.ts`) | round-trip + corruption tests | Extend to run history when it grows |
| Connection management | Implemented | pooled HTTP driver for app (`src/db/index.ts`), unpooled for drizzle-kit only | build + live queries | — |
| Object storage | Proposed | docs/ARCHITECTURE.md §files | — | Blocked: no provider chosen |
| CDN | Proposed | ARCHITECTURE.md | — | Blocked with object storage |
| Error boundaries | Implemented | `error.tsx`, `global-error.tsx`, `not-found.tsx` | build + manual render | — |
| Structured logging | Implemented | `lib/observability/*` | unit tests (redaction) | Add request-scoped context when APIs grow |
| Health checks | Implemented | `/api/health`; `/api/ready` incl. timeout-bounded DB check | runtime-verified 200/503 | — |
| Environment validation | Implemented | `lib/config/env.ts` | 5 unit tests | — |
| Queues/workers | Implemented | persisted lifecycle plus signed QStash jobs, retries, deduplication, flow control, and an idempotent worker | unit/integration tests + staging delivery trace | Tune concurrency from telemetry |
| Session expiry | Partially verified | SDK: session-data cache TTL 300 s; token TTL is server-side (Neon) | package docs | Confirm token TTL in Neon console |
| Password-reset expiry | Blocked | Reset flow not implemented in app; provider-side | — | Verify when reset UI ships |
| Backups | Proposed | DEPLOYMENT.md (Neon PITR) | — | Enable/verify restore drill |
| Migration safety | Implemented | drizzle-kit, committed SQL migrations 0000/0001, unpooled-only, CI drift check | applied to 3 Neon branches | Expand/contract policy holds |
| Strict TypeScript | Implemented | `tsconfig.json` `strict: true` (pre-existing) | tsc pass | — |
| Automated tests | Implemented | vitest, 259 unit + 1 env-gated DB integration test; CI workflow | `npm test` + CI | Browser tests for signed-in flows |
| Production build | Implemented | `npm run build` pass | CI-able | — |
