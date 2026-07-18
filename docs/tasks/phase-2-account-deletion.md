# Task: Phase 2 - Self-service account deletion via emailed confirmation link

## Context

SafariCharge V2: Next.js 16 (App Router, Turbopack, `proxy.ts` middleware),
React 19, strict TypeScript, Drizzle ORM + Neon Postgres (neon-http driver),
Neon Auth (Better Auth under the hood). Per `AGENTS.md`, read the relevant guide
in `node_modules/next/dist/docs/` before writing Next code - this Next has
breaking changes vs older versions. Em/en dashes are prohibited (`npm run
check:dashes`).

Phase 1 (merged as #14) added the email system you will build on:
`src/lib/email/{client,tokens,templates,categories}.ts`,
`src/features/newsletter/*`, and the `email_subscribers` table. Production env is
already set: `RESEND_API_KEY`, `EMAIL_FROM`, `APP_BASE_URL`. `EMAIL_TOKEN_SECRET`
is optional (falls back to `NEON_AUTH_COOKIE_SECRET`).

## Goal

A signed-in user can permanently delete their account, confirmed via an email
link. **Decided UX (do not redesign):**

1. On `/workspace/account` a "Danger zone" section has a "Delete account" button
   that triggers a branded confirmation email.
2. The email carries a signed, expiring link (1 hour TTL).
3. The link opens a **public** confirmation page that requires an explicit
   "Yes, permanently delete" click. Never delete on GET.
4. On confirm: delete the user's app data and the Neon Auth user, then sign out
   and show a "your account has been deleted" result.

## Reuse existing infrastructure

- Tokens: `src/lib/email/tokens.ts` already supports the `"delete-account"`
  purpose. Use `createEmailToken({ purpose: "delete-account", email,
  subject: authUserId, ttlSeconds: 3600 })` and
  `readEmailToken(token, "delete-account")`. **Re-verify the token at the actual
  deletion step, not only on page load.**
- Email send: `sendEmail` in `src/lib/email/client.ts`. Add
  `renderAccountDeletion({ confirmUrl })` to `src/lib/email/templates.ts` -
  strong warning, states the 1-hour expiry, and "if you did not request this,
  ignore this email and consider changing your password."
- Links: `baseUrlFromHeaders` in `src/lib/http/base-url.ts`.
- Auth: server `auth` in `src/lib/auth.ts`; `auth.getSession()`;
  `session.user.id` is the `auth_user_id`, `session.user.email` the email.

## Deletion primitive - INVESTIGATE AND VERIFY FIRST (critical)

The confirmation link may be opened without a live session, so a session-only
delete may be insufficient. Determine which of these actually works for this
project and prefer the most robust:

- `auth.deleteUser(...)` - Better Auth self-service (POST `delete-user`); needs
  a live session and may not be enabled in the Neon Auth config.
- `auth.admin.removeUser({ userId })` - (POST `admin/remove-user`); needs admin
  privileges that may not be granted to our server.
- Direct SQL `DELETE` on `neon_auth."user"` plus the user's rows in
  `neon_auth."session"/"account"/"verification"/"member"` - works from an admin
  connection; **check whether the app runtime `DATABASE_URL` role has DELETE on
  the `neon_auth` schema** (it may not).

**Test safely:** create a throwaway account through the sign-up API, attempt the
deletion paths on THAT account, then clean it up. Never run destructive tests on
real users. Neon project `odd-scene-22777380`; production branch
`br-noisy-surf-awwdoy3r`; `neon_auth` tables are `user/account/session/
verification/member`. For local destructive testing use the `vercel-dev` branch
(the `.env.local` `DATABASE_URL`), NOT production.

Recommended resolution: if a valid token AND a live session are present, use
`auth.deleteUser`. If a valid token but no session, delete app data and then use
whichever auth-user deletion is verified to work (`admin/remove-user` or direct
SQL); if neither is available to the app, fall back to requiring the user to be
signed in ("please sign in to confirm deletion"). Document the chosen path.

## App-data deletion (our Postgres, keyed by `auth_user_id`)

The app uses the **neon-http** driver (`src/db/index.ts`); interactive
`db.transaction()` is NOT supported there. Use `db.batch([...])` for atomicity,
or ordered sequential deletes with careful failure handling. Verify against the
installed `drizzle-orm`.

- `organization_members`: remove the user's memberships.
- `organizations`: where the user is the ONLY member, delete the org (FK
  `onDelete: cascade` removes sites -> scenarios -> assumption_sets ->
  calculation_runs -> calculation_run_events, plus uploaded_assets,
  generated_reports, tariff_profiles, audit_events). Where the user is the last
  OWNER of an org that still has other members, promote the earliest-joined
  remaining admin (else member) to owner so the org is never left ownerless,
  then remove the user's membership. Never delete an org that still has other
  members.
- `email_subscribers`: delete rows matching the user's email and any matching
  `auth_user_id` (full erasure).
- `audit_events` authored by the user in SURVIVING orgs: delete rows where
  `auth_user_id` = the user (rows in deleted orgs go via cascade). Call out this
  erasure-vs-audit-integrity trade-off in the PR description.

Order: delete app data first, then the Neon Auth user. If auth-user deletion
fails, surface an error and do NOT report success.

## Routes and pages

- `/workspace/account` (gated): add a "Danger zone" with a server action
  `requestAccountDeletion` that reads the session, builds the token + link, sends
  the `renderAccountDeletion` email, and returns "check your inbox." Only ever
  acts on the signed-in user's own account.
- `/account/delete` - a **public** confirmation page (it must sit OUTSIDE
  `/workspace` so the `proxy.ts` matcher `/workspace/:path*` leaves it public).
  Server component: read the token, `readEmailToken("delete-account")`; on
  invalid/expired show a clear message; on valid show the email plus a form with
  "Yes, permanently delete my account" and a Cancel link. Never delete on GET.
- Deletion executor (server action or POST route): re-verify the token, perform
  the deletion, `auth.signOut()` if a session exists, then redirect to a
  `/account/deleted` result page (or home with a flag).

## Security

Irreversible, so require the explicit confirm click (no one-click from email).
Token TTL 1 hour, single-purpose, signed; re-verify at deletion time. Do not
reveal whether an account exists. Write one erasure audit log line (outside the
deleted orgs; no PII - a user-id hash and timestamp).

## Optional (satisfies "delete accounts via the emails they receive")

Add a "Manage or close your account" footer link (to `/workspace/account`) in
the newsletter templates (`renderWelcome` etc.). Not required.

## Tests

- `renderAccountDeletion` template (contains the confirm URL, the warning, the
  expiry note).
- Deletion service unit tests: sole-owner org deletion; shared-org last-owner
  promotion; membership-only removal; `email_subscribers` erasure. Mock `@/db`
  (neon-http), the auth-user deletion call, and `sendEmail`, following the
  existing vitest style (node env, `src/**/*.test.ts` only).
- Token purpose/expiry are already covered in `src/lib/email/tokens.test.ts`.

## Docs

Update `docs/EMAIL_BRANDING.md` roadmap: mark "Account deletion via email" done
and document the flow and the chosen deletion primitive.

## Guardrails

- Work on a feature branch; open a PR; **do NOT merge to main without asking the
  owner.**
- All green before the PR: `npm run lint && npm run typecheck && npm test &&
  npm run build`. No em/en dashes.
- Match the existing compact, commented code style.
- If a migration is needed (e.g., an erasure-audit table), generate it with
  `npm run db:generate` but **do NOT apply it to production** - note in the PR
  that the owner must apply it (as was done for migration 0003).
