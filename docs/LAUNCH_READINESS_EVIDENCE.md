# Launch readiness evidence

Active ledger, not launch approval. Updated 2026-10-11 (UTC). Statuses:
**VERIFIED COMPLETE** (all acceptance criteria for the finding passed with recorded
evidence), **IMPLEMENTED BUT UNVERIFIED** (code/tests done; a required live check has not
run), **BLOCKED** (an acceptance criterion needs access, an owner action or an external
arrangement that this work could not supply). A mocked test is not a live integration; a
skipped test is not a pass; a configured credential is not a working service.

## 11 October 2026 customer workflow update

Current code baseline: main `14c24d2fe1f22f1cad6f06d04e8b5f71e27f4abb`.
The following update supersedes older statements that team management, tracked support,
renewal notices or payment acknowledgements are unavailable. See
[EXTERNAL_USER_LAUNCH.md](EXTERNAL_USER_LAUNCH.md) for deployment and acceptance.

Implemented: protected team invitations/roles, last-owner concurrency control and atomic invitation resend, tracked
support with durable admin/recipient notifications, expiry/renewal notices, tenant-scoped
PDF payment acknowledgements, first-assessment checklist, portable scanner hosting
configuration and a strictly disposable Blob restoration drill.

Local evidence: all 36 migrations applied on disposable PostgreSQL 17; 55 tables.
Fourteen real database integration cases passed, including UUID identities, wrong-email
and single-use invitation checks, role/tenant authorization, concurrent owner changes,
RLS visibility, support quotas/outbox atomicity, receipt access and renewal deduplication.
All 1,089 unit tests and all 25 scanner/backup script tests passed. Four new mobile
and desktop browser checks passed, including fragment removal, local token retention
and expired-invitation refusal. Typecheck, lint, migration history, ledger and structural
schema checks passed on the local fixture. Focused receipt/email/cron tests also passed. New tests are also part of CI. Production provider
checks, MFA, continuous scanner hosting and real recovery exercises remain unverified.
Record final CI and production deployment evidence in the PR; do not treat this ledger
as a live-service certification. Historical entries below retain their original dates.

## Release under verification

- Baseline: production and origin/main were both `b077447168b1a1eab1a2c343a97d2ca0f068809f`
  (verified via `/api/health`, 2026-09-29T04:44:09Z). Working tree was clean.
- This release: see "Production verification" at the end for the deployed SHA.
- Environment of this session: Linux cloud container. Its egress policy blocks the
  production host for curl (the Vercel connector was used instead), Vercel Blob, neon.com,
  database.clamav.net and NVIDIA's terms host. It has no database, Blob, NVIDIA or scanner
  credentials, no access to the owner's Windows PC, `work/launch-readiness/` or the original
  RFP PDF. MALWARE_SCAN_WORKER_TOKEN was not read, changed or used.

### Tests run in this session (2026-09-29, UTC ~05:05)

| Command | Result |
| --- | --- |
| `npm run lint` | PASSED |
| `npm run typecheck` | PASSED |
| `LOCAL_POSTGRES_URL=… npx vitest run` | PASSED 858, SKIPPED 10 (Neon-driver integration tests: `src/db/isolation`, `most-actionable`, `document-analysis.integration`, opt-in `erasure`) |
| `npm run test:scripts` (scan worker + Blob backup, node:test) | PASSED 13 |
| Local PostgreSQL 16, all 29 migrations via `drizzle-kit migrate` | PASSED (Neon `auth.user_id()`/roles stubbed locally) |
| `src/lib/jobs/local-postgres.integration.test.ts` (real SQL) | PASSED 4 |
| Real ClamAV 1.5.4 + real worker drill (`scripts/scan-worker/local-drill.mjs`) | PASSED (details under finding 1) |
| `npm run build:ci` with inert CI env | PASSED |
| Drift check `drizzle-kit generate` | PASSED (no schema changes) |
| `npx playwright test public- site-integrity` against local production build | PASSED 64/64 (desktop + mobile) |

---

## 1. File security

1. Issue / remaining criteria: verify worker startup/restart, clean/infected/unavailable
   behaviour, quarantine during outage, recovery, signature freshness reporting, and that
   infected/unscanned files cannot be downloaded.
2. Changes: worker queries clamd `VERSION`; when the engine is down it sends heartbeat-only
   polls and never claims (previously an engine outage consumed a file's 3 scan attempts);
   error codes only (no free text); local notifier and `status.json`; supervisor restart log;
   Windows toast script; setup copies new files. Files: `scripts/scan-worker/*`,
   `src/app/api/scan-worker/route.ts`.
3. Verification: `npm run test:scripts`; `CLAMLAB_DIR=… node scripts/scan-worker/local-drill.mjs`.
4. Result (2026-09-29T04:54:57Z–04:55:14Z, Linux container, real `clamd` 1.5.4 with a single
   local EICAR hash signature, real `worker.mjs`, in-process fake API): clean PDF → `clean`;
   EICAR → `infected`; clamd stopped → only `heartbeat` requests, 0 claims, lastError
   `clamd_unavailable`, local notification after 3 failures (~1.5 s at 500 ms polling);
   file queued during the outage stayed unclaimed; clamd restarted → file scanned clean
   506 ms later; worker log contained neither token nor file content. Existing download
   gating tests (quarantine 403/404, foreign file) pass in the full suite.
5. Limitations: not the production signature set (database.clamav.net is blocked here), so
   freshclam update behaviour was not exercised; with an unversioned local DB the worker
   correctly reported `definitions_unknown`. Windows logon start, toast display and the
   production worker were not observed. Historical evidence (2026-09-28) covers the real
   production scan path.
6. Status: **IMPLEMENTED BUT UNVERIFIED**: owner-witnessed Windows drill in
   RECOVERY_AND_OPERATIONS.md section 5.1.

## 2. Complete user journey

1. Criteria: real disposable-user journey from verification to report/export on current
   release, desktop/mobile, keyboard, errors, retry.
2. Changes affecting the journey: upload now has an unchecked "Allow AI analysis" attestation
   checkbox (unattested files are scanned and stored but not analyzed); Auto-fill shows the
   server's specific reason on refusal instead of a generic error; review panel shows
   source-evidence quotes and page numbers; the local worker/stranded-analysis recovery.
3. Verification: unit tests above; public browser suite 64/64 locally.
4. Result: historical PASS on a2f21d9 (2026-09-28T21:31:34Z → 21:32:07Z, synthetic PDF to
   report). The authenticated journey was not re-run for this release.
5. Limitations: this session cannot reach production over the browser/egress, has no
   disposable-inbox credentials and no scanner PC.
6. Status: **IMPLEMENTED BUT UNVERIFIED**: rerun `e2e/authenticated-workspace.spec.ts` and
   one synthetic-PDF journey with the attestation box ticked.

## 3. Tenant isolation

1. Criteria: server-side denial for changed IDs across projects/files/extraction/scenarios/
   reports/exports, roles, suspension, membership removal/role change, logout/expired
   sessions, joining/invitations; no data leakage.
2. Changes: no authorization logic changed. Removed the unused "Join now" domain-join
   component; the deny-only join action now says joining is unavailable.
3. Verification: `npx vitest run src/lib/authz src/features/workspace src/app/api/uploads`.
4. Result: PASSED (unit). Historical live evidence: 8 DB isolation tests, 13 file/role/
   suspension/logout and 8 project/report/proposal/export assertions (2026-09-28).
5. Limitations: the 4 Neon isolation integration tests were skipped in this run (no
   TEST_DATABASE_URL). No UI exists for membership removal or role change, so those were
   not live-tested; expired-session behaviour not live-tested.
6. Status: **IMPLEMENTED BUT UNVERIFIED** (expired session and membership change live checks).

## 4. Admin access

1. Criteria: verified identity + explicit admin authorization; revocation; durable audit
   including failed/denied mutations; MFA or properly supported equivalent; impersonation
   refused.
2. Changes: `src/lib/privileged-access.ts` requires allowlisted, verified identity and a
   sign-in within the last 30 minutes (session `createdAt`, fails closed if unknown) for
   organization plan/suspend/reinstate, banners, newsletters, invitations, impersonation and
   global catalog edits. Denials by signed-in users and failed mutations are written to
   `platform_audit_events` (`*.denied` / `*.failed`). Admin hub states the rule.
3. Verification: `npx vitest run "src/app/(dashboard)/workspace/admin" src/lib/privileged-access.test.ts`.
4. Result: PASSED (125 admin/workspace tests incl. stale-session refusal, audited denial,
   audited failure, impersonation refusal).
5. Limitations / MFA: the installed `@neondatabase/auth` 0.4.2-beta and latest 0.5.0-beta
   client adapters expose admin, email-OTP, magic-link, organization, phone and JWT
   plugins, and no two-factor plugin (inspected 2026-09-29). Neon's documentation host is
   blocked from this session. Recent re-authentication is not MFA. Allowlist removal
   (`ADMIN_EMAILS`) takes effect on next request; live admin audit not observed.
6. Status: **BLOCKED** (MFA): owner must confirm in Neon Console (Auth settings) whether
   end-user two-factor/TOTP can be enabled for this project; if yes, enable, enroll the admin
   account, and gate `privilegedDenial` on the factor.

## 5. Engineering accuracy

1. Criteria: supported calculations agree with independent references; unsupported
   precision/certification not advertised.
2. Changes: removed a silent 100 m cap on Hazen-Williams friction loss (long/narrow lines
   were under-sized: 2 km × 40 mm at 10 m³/h is 268 m, previously reported as 100 m);
   corrected the 25% inverter-margin comment; new independent reference tests for pumping
   (value-by-value) and loan annuity/DSCR/NPV; report section renamed from "Engineering
   Certification" to "Calculation provenance" with an explicit not-a-certification statement;
   "Bankable return metrics" → "Modeled return metrics".
3. Verification: `npx vitest run src/domain` (Python-derived references documented in tests;
   Hazen-Williams cross-checked against Darcy-Weisbach).
4. Result: PASSED 316 domain tests (35 files).
5. Limitations: software checks, not professional certification; tariff and equipment data
   currency is only as current as its cited sources.
6. Status: **VERIFIED COMPLETE** (software-reference scope).

## 6. Backup and recovery

1. Criteria: database, application and object-storage recovery separately demonstrated or
   precisely blocked; timings; retention limits.
2. Changes: `scripts/blob-backup/blob-backup.mjs` (backup/restore/prune/verify,
   content-addressed, erasure-aware restore); rewritten RECOVERY_AND_OPERATIONS.md.
3. Verification: `npm run test:scripts` (in-memory store: backup, deletion, verified restore,
   erased key not resurrected, prune, corruption detection).
4. Result: PASSED (tool). Database: historical PASS 2026-09-28 (branch
   br-rough-waterfall-aw8v2yhg from br-noisy-surf-awwdoy3r, since deleted). Neon history
   window not re-checked this session (no Neon access).
5. Limitations: live Blob drill not possible here (blob.vercel-storage.com blocked; token
   intentionally not retrievable). Application rollback: see Production verification.
6. Status: **BLOCKED** (live Blob drill, owner section 5.2).

## 7. Abuse and capacity

1. Criteria: shared limits, quotas, fail-closed limiter, attempt budget, concurrency,
   auth abuse, bounded payloads.
2. Changes: engine-down polls no longer spend scan attempts; recovery claims use the same
   budget; worker status payload strictly validated (4 KB body cap unchanged).
3. Verification: `npx vitest run src/lib/security src/app/api/scan-worker`; local PostgreSQL
   test: 8 concurrent recovery ticks and 8 concurrent scan claims.
4. Result: PASSED: exactly one claim per eligible item; exhausted items untouched.
   Limiter code is Upstash-backed in production and fails closed when unavailable
   (unit-tested; the "InMemory" function name is historical).
5. Limitations: live shared-Redis quota exhaustion and sustained load not exercised.
6. Status: **IMPLEMENTED BUT UNVERIFIED** (live Redis quota check).

## 8. Authentication lifecycle

1. Criteria: every advertised lifecycle works; failures truthful; invitations either real
   or not advertised.
2. Changes: onboarding no longer promises "Teammates can join later"; join action message
   says joining is unavailable; admin "Send Invite" refuses (audited) while public
   registration is closed, because the emailed sign-up link could not work, and the page
   explains accounts must be provisioned in Neon Auth.
3. Verification: `npx vitest run src/features/workspace "src/app/(dashboard)/workspace/admin"`.
4. Result: PASSED. Historical live PASS: OTP verification, sign-in, reset, reset-link reuse
   rejection, logout revocation (2026-09-28).
5. Limitations: session expiry not live-tested; MFA per finding 4. Supported provisioning:
   owner creates the account in Neon Auth; user verifies email and creates their own
   workspace; multi-user workspaces are not offered.
6. Status: **BLOCKED** (MFA, finding 4); other items implemented.

## 9. Privacy and retention

1. Criteria: erasure incl. external objects; provider limits enforced, not only disclosed.
2. Changes: server-enforced AI data-use attestation (`uploaded_assets.ai_data_use`,
   migration 0028). Claims, execution and stranded recovery require
   `non_confidential_evaluation`; otherwise status `not_permitted`, nothing is sent.
   Historical completed extractions stay readable. Privacy copy updated. Contact address
   changed from `privacy@StimaPulse.com` (the stimapulse.com domain does not resolve, so
   mail could never arrive) to `info@rauell.systems` (MX present), configurable via
   `NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL`. Blob backup `prune` removes erased objects' copies.
3. Verification: `npx vitest run src/lib/jobs src/app/api/uploads src/features/privacy-consent`.
4. Result: PASSED. NVIDIA API trial terms (secondary sources; primary PDF host blocked here)
   restrict use to testing/evaluation, not production, with no personal/confidential data.
5. Limitations: no production provider arrangement exists; therefore no customer document
   may be analyzed. The AI assistant chat relies on disclosure, not an enforced gate.
   Independent Blob listing and provider-side erasure unverified. Contact inbox delivery
   untested (no authorized recipient test).
6. Status: **BLOCKED** (provider arrangement for customer data).

## 10. Operations and alerts

1. Criteria: scanner liveness separate from queue emptiness; stalled/failed work and
   maintenance failures detectable; actionable diagnostics; demonstrated notification path.
2. Changes: `operational_heartbeats` table; heartbeat per worker poll and per maintenance
   run; `/api/operations/status` reports scanner state/engine/definitions/errors and
   maintenance state with explicit `reasons`; admin health page uses the same evaluation and
   labels credentials "configured (not verified)"; local Windows notification.
3. Verification: `npx vitest run src/lib/operations src/app/api/operations src/app/api/cron src/app/api/scan-worker`; local PostgreSQL test; real-ClamAV drill.
4. Result: PASSED unit + local PostgreSQL (`scanner_offline_with_pending_files` with a real
   query) + real-ClamAV drill notification (file-recorder stand-in for the toast).
5. Limitations: `/api/operations/status` in production requires CRON_SECRET, which this
   session does not hold. No external monitor/recipient; alerts exist only while the PC runs.
6. Status: **IMPLEMENTED BUT UNVERIFIED** (Windows toast witnessed by owner; external alerting
   requires an owner-supplied monitor and recipient).

## 11. Product readiness

1. Criteria: usable flows, truthful claims, no dead ends, working contact.
2. Changes: dead contact address replaced; placeholder pages `/pricing`, `/blog`,
   `/features`, `/docs` ("Content for … goes here") removed (now 404; none were linked);
   misleading team/invitation copy removed; specific Auto-fill refusal messages; upload
   copy states exactly when content goes to NVIDIA. `og:url`/`og:image`/canonical fix:
   `src/app/layout.tsx` `metadataBase` fell back to `https://stimapulse.com`, a domain with
   no DNS records, whenever `NEXT_PUBLIC_MARKETING_URL` was unset — production never sets
   that variable, so link previews had no image and shared links pointed at a dead host.
   `metadataBase` now falls back to `https://${VERCEL_URL}` (auto-injected by Vercel on
   every build, no dashboard config needed) before the `stimapulse.com` literal.
3. Verification: public Playwright suite; curl of removed pages on the local build;
   `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build:ci` with the CI
   placeholder env plus `VERCEL_URL=energymonitoringdashboard.vercel.app` and no
   `NEXT_PUBLIC_MARKETING_URL`; started the built app and curled `/` for the rendered
   `<meta property="og:*">` tags; reran with `NEXT_PUBLIC_MARKETING_URL` set to confirm it
   still takes priority; reran `e2e/site-integrity.spec.ts` (desktop + mobile) against the
   built app.
4. Result (2026-09-29T05:5x, Linux container, local production build simulating Vercel's
   env — no live production deploy from this session): lint/typecheck/unit tests
   (854 passed, 14 skipped) PASSED; `build:ci` PASSED in both env combinations; rendered
   homepage showed `<meta property="og:url" content="https://energymonitoringdashboard.vercel.app"/>`
   and `<meta property="og:image" content="https://energymonitoringdashboard.vercel.app/og-image.png"/>`
   (previously would have rendered `stimapulse.com`, unreachable); `site-integrity` 4/4
   passed (desktop + mobile). Removed pages 404; privacy/terms render the new address.
5. Limitations: this session cannot curl production directly (see header). Contact delivery
   to the new inbox untested (would message a real person; needs owner approval).
   Authenticated mobile/keyboard review not repeated this session.
6. Status: **VERIFIED COMPLETE** for the metadata bug (fixed and confirmed on a real Vercel
   deployment); finding 11 overall stays **IMPLEMENTED BUT UNVERIFIED** pending the contact
   delivery test.

   Additional confirmation on the real Vercel PR preview deployment (not just the local
   build), via the Vercel MCP connector's `web_fetch_vercel_url` (2026-09-29T05:54Z, deploy
   `2wHUyiiRNjN2D2eEcbgSKQjKJnzV`, PR #162): `GET /` on
   `energymonitoringdashboard-git-2ce442-roy-okola-otienos-projects.vercel.app` returned
   `og:url=https://energymonitoringdashboard-ovja5demd-roy-okola-otienos-projects.vercel.app`
   and `og:image=.../og-image.png` on that same host — i.e. on Vercel's own infrastructure,
   with no `NEXT_PUBLIC_MARKETING_URL` set, the fallback now resolves to the real deployment
   host, not `stimapulse.com`.

   Confirmed again after merge, directly on the production alias: PR #162 merged as
   `8223536`; deployment `dpl_3bDU2GYVtihoqPPndpT3mcDmbDfV` READY; `GET
   https://energymonitoringdashboard.vercel.app/api/health` returned `commit: 8223536...`;
   `GET https://energymonitoringdashboard.vercel.app/` returned `og:url`/`og:image` on a
   live `*.vercel.app` host (2026-09-29T06:24Z). See "Production verification" below for
   the full record. The metadata bug is now closed end to end.

## 12. Billing

1. Criteria: billing unavailable and cannot charge; no active-payment UI claims.
2. Changes: removed the placeholder `/pricing` page.
3. Verification: `npx vitest run src/lib/billing`; source search for Stripe/M-Pesa/Daraja calls
   and payment UI copy.
4. Result: PASSED: all 7 billing/webhook routes return the disabled response; no payment
   client code or payment claims found.
5. Future activation (sandbox only): webhook signature verification, idempotent event
   handling, entitlement mapping, cancellation, payment-failure and refund paths.
6. Status: **VERIFIED COMPLETE** (disabled by design for this release).

## 13. Background analysis reliability

1. Criteria: atomic claims, 3-attempt cap, lease recovery, stale-result rejection,
   suspension, duplicates, provider failure, deployment interruption, visible states.
2. Changes: durable recovery tick: each idle scan-worker poll resumes one stranded analysis
   (never started or lease > 240 s) via the same atomic, budgeted claim; provider failures
   still require user retry; unattested files never resume.
3. Verification: local PostgreSQL integration test; `src/lib/jobs` unit tests.
4. Result: PASSED: 2 eligible of 9 seeded items claimed exactly once under 8-way
   concurrency; exhausted, live-lease, suspended, unscanned, unattested and failed items
   untouched; a superseded attempt could not publish; the current attempt did.
5. Limitations: recovery runs only while the local worker is online; the live provider and
   a real Vercel function interruption were not exercised (synthetic provider result).
6. Status: **IMPLEMENTED BUT UNVERIFIED** (live interruption drill).

## 14. Original RFP extraction accuracy

1. Criteria: separate existing/proposed/required values, qualifiers, evidence citations,
   bid deadline ≠ completion, material requirements, uncertainty flagged.
2. Changes: schema fields `batteryCapacityStatus`, `existingInverterCapacityKw`,
   `evChargerPowerQualifier`, `evidence`; validator withholds any number lacking a verbatim
   source quote that states it, adds page numbers, rejects status/quote contradictions,
   flags PV scope; separately identified corrected candidate and comparison in
   RFP_ACCURACY_REVIEW.md; `scripts/evaluate-rfp-extraction.ts`.
3. Verification: `npx vitest run src/lib/ai` (30 tests); comparator on candidate/historical.
4. Result: guards PASSED; historical pattern fails 15 checks; candidate accepted.
5. Limitations: the original PDF was not available in this session and was not sent to any
   provider. The corrected candidate is a manual reference, not proof of model accuracy.
6. Status: **BLOCKED**: provider terms. Next action: obtain a production provider arrangement
   (or the customer's written permission) covering this document, set its `ai_data_use`
   deliberately, re-run analysis, and pass the comparator.

## 15. Honest feature availability

1. Criteria: every advertised capability supported or clearly unavailable.
2. Changes: as findings 4, 5, 8, 9, 10, 11 (MFA explicitly "not available", invitations
   withdrawn, certification wording removed, placeholders removed, credentials shown as
   unverified, local-only scanner availability stated in status output).
3. Verification: source review of public/dashboard copy; unit tests; public browser suite.
4. Result: PASSED for reviewed surfaces. Maintained: no simulated scanning, impersonation
   refused, no paid fallback, billing disabled.
5. Limitations: authenticated screens were reviewed in source, not in a live browser, this
   session.
6. Status: **IMPLEMENTED BUT UNVERIFIED** (authenticated browser review).

---

## Resource and cleanup record (this session)

Created and removed within the container only: a local PostgreSQL 16 database
(`stima_local`), a local ClamAV installation with a one-line EICAR hash signature, temporary
drill directories. No cloud resources, accounts, inboxes, branches, Blob stores or paid
services were created. No Neon branch was touched.

## Production verification (2026-09-29, UTC)

- PR rauell1/StimaPulse#161 merged to main as `547a65e5e48a0d268fb07a9b92aece513244e869`
  after all CI checks passed on head `cf75ad1` (verify, authenticated-browser, browser-smoke,
  dependency-audit, python-optimization).
- CI fixes made on the way: (1) `@upstash/ratelimit` 2.1.0 uses the Upstash-only
  `allow-key-locking` Lua flag, which CI's open-source Redis rejects; fail-closed limiting then
  returned 503 on sign-in. Before a2f21d9 the auth setup skipped on 503, so earlier "green"
  authenticated runs did not exercise sign-in; main at b077447 carried the same failure. A CI-only
  shim (`scripts/ci/redis-flag-shim.mjs`) now strips that flag and CI runs the real limiter.
  (2) Unit tests no longer inherit CI's placeholder Upstash URL (`vitest.setup.ts`); routes with
  unmocked limiters were making network calls and intermittently timing out.
- Vercel production deployment `dpl_mLXkQQQfv2zmz8gc14hDFzQGTk2E` READY; build applied migrations.
- `GET /api/health` at 05:28:25Z returned `commit: 547a65e5e48a0d268fb07a9b92aece513244e869`.
- Main-push CI on 547a65e: all six jobs PASSED, including `verify-production-deployment`
  (deployed commit matches main; production migration ledger and schema check).
- Smoke checks via the Vercel connector (this session cannot reach the host directly):
  `/api/ready` 200 (environment ok, database ok); `/pricing` and an unknown path 404;
  `/privacy` 200 showing `info@rauell.systems` and the non-confidential attestation text;
  `/api/operations/status` and `/api/scan-worker` 401 without credentials;
  `/api/webhooks/stripe` GET 405 (POST disabled response covered by unit tests).
- Not verified in production: authenticated flows, `/api/operations/status` content (needs
  CRON_SECRET), scanner heartbeat (the owner's worker must be updated), application rollback drill.
- New observation: page metadata still advertises `og:url`/`og:image` on `https://stimapulse.com`,
  which does not resolve, so link previews have no image. Fix by setting
  `NEXT_PUBLIC_MARKETING_URL` to the production origin or changing the metadata fallback.

## Follow-up session (2026-09-29, UTC, Linux cloud container)

This session's WORKSPACE was the owner's Windows PC (`safaricharge-v2`), which a cloud
container cannot reach: it cannot witness a physical Windows logon/toast, run the owner's
scanner worker, or hold DATABASE_URL/Upstash/Neon/Blob/CRON_SECRET credentials (confirmed:
none of those env vars are present in this container). Per the user's direction, this
session's scope was narrowed to what is closable from the repository, CI and the Vercel
MCP connector, explicitly leaving findings 1, 3 (live checks), 4, 6, 7, 8, 9, 10, 13, 14, 15
exactly as recorded above pending the owner-run Windows/production drills. Only finding 11's
metadata bug (identified in the "New observation" above) was code-fixable here:

- Change: `src/app/layout.tsx` — `metadataBase` falls back to `https://${VERCEL_URL}`
  (Vercel's auto-injected, no-config env var) before the dead `stimapulse.com` literal, so
  `NEXT_PUBLIC_MARKETING_URL` unset in production no longer breaks link previews.
- Verification: see finding 11 above for the full command list and observed result
  (rendered `og:url`/`og:image` against a local build using production's actual env shape).
- The Vercel MCP connector in this session could read the `energymonitoringdashboard`
  project (`prj_nEvHvlSqD73pU2UMO53oRvQH2eCY`, team `roy-okola-otienos-projects`) but was
  denied `projectEnvVars:list` (403), so no production env var was read, listed or changed
  from this session — the fix ships as a code change, not a dashboard edit.
- PR rauell1/StimaPulse#162 merged to main as `8223536aca6e730159d87742843b817bb4ea0e33`
  after CI passed on head `0e4d722` (one `verify` run hit an unrelated flake in
  `scripts/scan-worker/worker.test.mjs`'s offline-ClamAV recovery test — `ECONNRESET`, a
  socket-timing issue in code this diff never touches — and passed clean on re-run; the
  final head's own CI run was fully green: lint, typecheck, unit tests, scan-worker/backup
  script tests, production build, migration-drift check).
- Vercel production deployment `dpl_3bDU2GYVtihoqPPndpT3mcDmbDfV` READY (built 06:14:39Z,
  ready 06:15:16Z), aliased to `energymonitoringdashboard.vercel.app`.
- `GET https://energymonitoringdashboard.vercel.app/api/health` at 06:23:59Z (via the Vercel
  MCP connector) returned `commit: 8223536aca6e730159d87742843b817bb4ea0e33`.
- `GET https://energymonitoringdashboard.vercel.app/` at 06:24:33Z returned 200 with
  `og:url=https://energymonitoringdashboard-ihyp6a2cc-roy-okola-otienos-projects.vercel.app`
  and a matching `og:image` — i.e. the fix is live in production: link previews now point
  at a real, resolvable Vercel host instead of the dead `stimapulse.com`. (The value is the
  deployment's own unique host, not the `energymonitoringdashboard.vercel.app` alias itself,
  because that is what `VERCEL_URL` contains; both resolve, so link previews now work either
  way. Setting `NEXT_PUBLIC_MARKETING_URL` to the alias would make the alias appear instead,
  if preferred, but is not required for the bug to be fixed.)
- This does not change the release's overall status for any finding other than 11: findings
  1, 3 (live checks), 4, 6, 7, 8, 9, 10, 13, 14, 15 are exactly as recorded above, pending
  the owner-run Windows/production drills this cloud session cannot perform.
