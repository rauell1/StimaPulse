# Launch readiness evidence

Audit date: 2026-09-28. Baseline: eb1cc5d. This is an active evidence ledger, not launch approval. Implementation and verification are independent. PASSED means only the named check passed; FAILED means an observed check failed; UNVERIFIED means evidence is absent. Existing evidence is not a fresh pass. No paid resources, new AI providers, customer deletion, production restore, public signup or billing activation are authorized by this tracker.

## 1. File security

- Implementation: Implemented. real ClamAV protocol, lease-bound verdicts, quarantine/download gates and automatic clean-PDF analysis remain in place. New storage paths are bound to tenant and uploader.
- Verification: PASSED: scanner protocol (5 tests), fresh local ClamAV clean/EICAR/offline checks on September 28, live quarantine and foreign-file denial. Windows worker task observed Running; definitions updated September 28. A new production PDF remained quarantined (403), then the real local worker scanned it and automatic analysis completed. UNVERIFIED: witnessed Windows sign-in restart.
- Reproduce: `npm test -- src/lib/uploads; node --test scripts/scan-worker/*.test.mjs`.
- Operating constraint: User explicitly chose local scanning; no always-on host exists. Files remain quarantined while the PC/worker is offline. Restart and queue monitoring still need operational acceptance.

## 2. Full user journey

- Implementation: Partial: upload binding, exhausted-analysis UI, explicit review-before-Auto-fill guidance and readable retry failures improved; existing calculation/save/report flows retained.
- Verification: PASSED on disposable branch: two real signups, delivered verification codes, verified sign-in, separate workspaces/projects, calculation, save, report/proposal and export; 18 authenticated desktop/mobile browser checks. PASSED on production a2f21d9: synthetic PDF upload, quarantine, real scan, NVIDIA analysis, mandatory review confirmation, Auto-fill, calculation, save and rendered report in approximately 33 seconds. All eight numeric fixture values matched; unsupported completion-date evidence was conservatively withheld.
- Reproduce: `npm run test:e2e -- e2e/authenticated-workspace.spec.ts`.
- External prerequisites: Disposable verified account, inbox, workspace and scanner online; signup through report including retries.

## 3. Tenant isolation

- Implementation: resolveActor excludes suspended organizations; download/extraction return 404 for foreign resources. Upload completion checks tenant/uploader paths. A newly discovered arbitrary-organization join action is now denied server-side; matching email domains no longer expose or join workspaces.
- Verification: PASSED: eight live database integration tests; two-account HTTP checks for changed file/extraction IDs, viewer denial, suspended organization denial and logout. Saved project/report/proposal deny the second account; export returns 404. Streamed Next.js not-found pages may have HTTP 200 but contain no foreign project data. New join regression test passes.
- Reproduce: `npm test -- src/db/isolation.integration.test.ts src/lib/authz`.
- External prerequisites: Two disposable organizations/accounts and test database; direct changed-ID requests for projects/files/reports/analysis.

## 4. Admin access

- Implementation: Implemented. verified-email gates on privileged mutations; validated organization plans/IDs/dates; transactional organization and banner audit. Durable platform attempt/delivery records for invites, newsletters and catalog changes. Impersonation refuses even verified admins.
- Verification: PASSED: denied side effects, disabled impersonation, invalid plan, transactional audit failure tests. UNVERIFIED: live admin audit, suspension and MFA/session revocation.
- Reproduce: `npm test -- src/app/(dashboard)/workspace/admin`.
- External prerequisites: Privileged disposable account; verify suspension and role revocation live.

## 5. Engineering accuracy

- Implementation: Existing independent fixtures retained: sizing-reference.test.ts cites hand-verified workbook rules; engine/financial.test.ts uses hand-calculated NPV/IRR; tariffs.test.ts and water-engineering.test.ts cover units and limits. Public partial simulations explicitly disclose demonstration assumptions.
- Verification: PASSED: domain tests in full suite. UNVERIFIED: independent professional sign-off and source tariff/manufacturer currency; tests are not certification.
- Reproduce: `npm test -- src/domain`.
- External prerequisites: Independent engineer review of units, tariffs, equipment constraints and financial assumptions.

## 6. Recovery

- Implementation: Disposable recovery branch created from a requested historical point; rollback procedure documented in RECOVERY_AND_OPERATIONS.md.
- Verification: PASSED: Neon Free plan history configured to 21,600 seconds (six hours); branch br-rough-waterfall-aw8v2yhg recovered from production parent br-noisy-surf-awwdoy3r at parent LSN 0/7AE2940. Readable snapshot contained 2 organizations, 3 sites, 3 scenarios, 1 asset and 28 migrations; saved RFP extraction/hash matched production. Production was not restored or modified. UNVERIFIED: Blob recoverability and application rollback drill; this check is not an RPO/RTO SLA.
- Reproduce: `Read docs/CUTOVER_RUNBOOK.md and docs/DEPLOYMENT.md`.
- External prerequisites: Read-only backup configuration access and authorized disposable restore target; never production.

## 7. Abuse/capacity

- Implementation: Implemented. shared 10 uploads/hour/workspace, 20 requested analyses/hour/workspace, 3 attempts/file, public calculation limits, existing login/assistant limits. Paid gateway fallback disabled when NVIDIA unavailable. Public AI diagnostic endpoint returns 405.
- Verification: PASSED: rate-limit failure-closed and retry-budget tests; eight simultaneous live database claim attempts yielded exactly one claimant. UNVERIFIED: shared Redis quota exhaustion and sustained load.
- Reproduce: `npm test -- src/lib`.
- External prerequisites: Disposable load target and free-quota outage/concurrency checks; auth provider login limits.

## 8. Authentication

- Implementation: managed auth lifecycle retained; privileged mutations require verified email; public signup gate unchanged. Added public OTP verification page and sign-in link. Recovery now reports provider errors rather than claiming success. Required-auth test setup fails instead of silently skipping unavailable auth.
- Verification: PASSED: two disposable Mail.tm inboxes received Neon OTPs; accounts verified and signed in. Password-reset email delivered, UI reset succeeded, old password rejected, new password accepted, consumed link rejected; logout revoked file access. UNVERIFIED: session expiry, invitation lifecycle and privileged MFA. Provider plugin inventory/installed SDK did not expose a two-factor configuration; no MFA coverage is claimed.
- Reproduce: `npm run test:e2e -- e2e/authenticated-workspace.spec.ts`.
- External prerequisites: Two test accounts/inboxes; provider configuration for verification, recovery, sessions, invitations, roles and privileged MFA.

## 9. Privacy/retention

- Implementation: Implemented. retention deletes Blob first, preserves references on failure; sole-member deletion cleans uploaded files, report files and water documents before DB cascades; platform audit records included in account erasure. Privacy page discloses extracted content, NVIDIA recipient, scanner and retention behavior.
- Verification: PASSED: real disposable account erasure removed its organization, sites, memberships, Neon user/account/session and matching verification rows; mocked storage-failure preservation also passed. Production deletion through the delivered Resend confirmation email also completed for the synthetic-upload account, including the real Blob deletion operation. Independent checks found zero matching users, sessions, memberships, organizations, assets, scenarios and runs; the original RFP hash was preserved. Independent Blob listing, backup expiry and provider-side erasure remain UNVERIFIED; shared workspace data remains for other members.
- Reproduce: `npm test -- src/features/account-deletion src/app/api/cron/daily-maintenance`.
- External prerequisites: Disposable blob/database deletion test; provider retention confirmation including backups.

## 10. Operations

- Implementation: job backlog/failure counts on admin health; authenticated no-store /api/operations/status returns 503 for actionable queues/failures, without claiming an empty queue proves scanner availability. Cron partial failures return 503; prompt/extraction redaction and safe AI diagnostics remain in place.
- Verification: PASSED: redaction and cron failure tests. UNVERIFIED: delivered external alerts, scanner-offline alert, uptime monitor and support inbox delivery.
- Reproduce: `npm test -- src/lib/observability`.
- External prerequisites: Alert recipient and uptime service; demonstrate failed-job alert and scanner outage notification.

## 11. Product readiness

- Implementation: Implemented. retry-exhaustion and extraction-review messaging, labeled banner input, truthful feature-flag and health copy.
- Verification: PASSED: 22 production public checks and 18 disposable authenticated desktop/mobile checks; real onboarding, empty projects, saved assessment, report/proposal, verification and recovery email flows. UNVERIFIED: every feature/error state and production support-inbox delivery.
- Reproduce: `npm run test:e2e`.
- External prerequisites: Browser runtime, disposable authenticated sessions and inbox; mobile/keyboard/error/empty-state review.

## 12. Billing

- Implementation: Implemented. billing routes remain disabled; no payment configuration or activation performed.
- Verification: PASSED: existing billing disabled and route suites. UNVERIFIED: provider webhooks/idempotency/entitlements/cancellation/failure handling; charging must stay disabled.
- Reproduce: `npm test -- src/lib/billing`.
- External prerequisites: Keep disabled; sandbox webhook/idempotency/plan/cancellation/failure evidence required before enabling.

## 13. Background analysis

- Implementation: Implemented. atomic database attempt increment/cap, existing lease/stale recovery and attempt-bound publication, suspension gate on claims/publication, truthful refused-claim response.
- Verification: PASSED: live database concurrency, expired lease recovery, stale attempt publication rejection, suspended publication rejection and three-attempt exhaustion. AI responses in this concurrency test are synthetic. UNVERIFIED: live provider/deployment interruption. Recovery is user retry, not a durable automatic analysis queue.
- Reproduce: `npm test -- src/lib/jobs/document-analysis.test.ts`.
- External prerequisites: Disposable provider/deployment interruption drill; recovery without duplicate publication.

## 14. RFP accuracy

- Implementation: Independent source comparison completed in RFP_ACCURACY_REVIEW.md. Added separate existing/expanded solar fields, bid deadline, completion-date source guard, fuller extraction instructions and explicit source-review confirmation before Auto-fill.
- Verification: Source SHA-256 matches the saved scan. FAILED accuracy acceptance: saved output confused the bid deadline with completion, inferred a total solar target and omitted material requirements/deliverables. Original saved extraction preserved. New guard regression tests pass; a fresh provider extraction still requires review.
- Reproduce: `Compare saved structured extraction field by field with source PDF`.
- Remaining: Re-run and compare extraction using the existing NVIDIA service before certifying corrected output. No other AI provider is authorized.

## 15. Honest availability

- Implementation: Implemented. simulated scan remains disabled, impersonation disabled server-side and in UI, feature-flag page marks runtime toggles unavailable, configured credentials are not shown as live verification, paid fallback disabled.
- Verification: PASSED: disabled-path/security tests and public smoke checks. UNVERIFIED: complete authenticated advertised-feature review.
- Reproduce: `npm test -- src/lib/billing src/lib/uploads src/app/(dashboard)/workspace/admin`.
- External prerequisites: Review remaining advertised functionality against live behavior; scanner is observed running, but witnessed logon startup remains unverified.


## Execution evidence and limits

- Baseline working tree was clean; HEAD and fetched origin/main both eb1cc5d. No scanner token was read, replaced or written.
- Public browser command: E2E_BASE_URL=https://energymonitoringdashboard.vercel.app npx playwright test e2e/public-accessibility.spec.ts e2e/public-homepage.spec.ts --reporter=list. First sandbox run FAILED due to ERR_NETWORK_ACCESS_DENIED; authorized network rerun PASSED 22/22. These checked the existing production deployment, not the new local code.
- Initial local build FAILED environment validation (missing auth cookie secret, then Redis). CI-style inert placeholders allowed build verification; no production secrets were overwritten and build:ci performs no migration/seed.
- Latest full suite and build results are recorded below after final edits. Eight integration tests require a disposable TEST_DATABASE_URL and remain skipped/unverified.
- Migration 0026 adds the analysis retry counter. Migration 0027 adds platform audit events. Schema snapshots committed with migrations; deployment must apply both before new runtime serves traffic.
- Recovery/deletion/privacy caveat: external storage deletion is not transactional with database deletion. On failure references remain for retry; an already deleted Blob cannot be undone by a later DB rollback. Concurrent workspace ownership changes and related-data cleanup still need a disposable live drill.
- Remaining external requirements after follow-up: witnessed scanner sign-in/startup; delivered monitoring/support alerts; Blob recovery/application rollback; privileged MFA/session/invitation checks; appropriate production AI-provider terms and corrected original-RFP extraction acceptance. The complete real-upload journey and production disposable-account deletion have passed. The user chose local scanning, not an always-on host. Do not enable public registration or billing to fabricate checks.

### Final local verification, 2026-09-28

- PASSED: npm test -- --reporter=dot: 805 passed, 8 skipped, 99 test files passed and 2 integration files skipped.
- PASSED: node --test scripts/scan-worker/*.test.mjs: 5 protocol tests. These are protocol tests, not a fresh live ClamAV/EICAR scan.
- PASSED: npm run lint, migration drift generation (no schema changes), git diff --check, and npm run build:ci with inert CI-style environment values. Build completed all 46 static pages.
- Admin page access also requires verified email; provider-side MFA remains unverified.
- The original baseline patch b807515503a8314c9d81a0496b7dbf6fbd0509fb was pushed to main and verified live. Follow-up findings and fixes described above require their own release verification.
- Private evidence in ignored work/launch-readiness/ now includes source text, disposable credentials, storage states and branch connection details. Never commit or print those files. Only sanitized evidence belongs in this ledger.

### Follow-up execution, September 28–29

- Approved stale branch preview/dependabot/npm_and_yarn/typescript-7.0.2 was retired only after PR 114 was confirmed closed and Vercel returned no deployments for that Git branch. Production and test,ci were untouched.
- Temporary recovery branch and two test inboxes were created within existing free capacity. Mailbox provider: https://mail.tm, used only for disposable verification/recovery messages.
- PASSED: 814 local tests (9 database tests skipped in this run); the 8 existing database tests plus 1 new concurrency test also passed separately against the disposable branch. Account erasure has its own explicit opt-in test and is recorded separately after execution.
- PASSED: 18 authenticated desktop/mobile browser checks, 13 live file/role/suspension/logout assertions and 8 project/report/proposal/export assertions. First browser attempts exposed missing project fixtures; after onboarding and project creation the complete suite passed.
- Sensitive Vercel Blob credential could not be retrieved for local upload testing. It was not weakened or replaced. Scanner token was not accessed or changed.
- September 28 automatic approval review hit a usage limit before the live account-erasure command executed. September 29 continuation resumed that check; results below supersede this interruption note.
- PASSED September 29: explicit opt-in account-erasure integration test, using an exact disposable endpoint guard, matching test identity and disposable-only workspace names. Seven related-data counts were zero after erasure. This fixture had no Blob objects, so Blob deletion is not claimed as live evidence.
- PASSED September 29 release checks: TypeScript, lint, git diff whitespace validation and full build:ci with inert CI environment settings. No migration or seed ran during this local build. New changes have no database migration.

### Production acceptance, September 29 (East Africa Time)

- Follow-up commit a2f21d9c4e5499f7fcca5c22bbdea51530e4d482 was pushed to main and its exact SHA verified live.
- A provider-admin-created disposable account verified its inbox and signed in with public registration still closed. Its PDF contained only synthetic campus requirements. Upload-to-report ran from 2026-09-28T21:31:34.694Z to 21:32:07.938Z. The review checkbox prevented premature Auto-fill; eight numeric values matched and the completion date was withheld when its source evidence did not pass the guard. This is not acceptance of the original Aga Khan extraction.
- Account deletion used the actual app confirmation email and UI, completing at 21:34:48.356Z. Independent database checks at 21:35:53.851Z confirmed all seven test-related counts were zero and the original customer RFP remained intact. The Blob delete operation succeeded as part of the flow; no independent storage listing was available.
- Upload now provides a keyboard-accessible Choose document button and directly discloses automatic NVIDIA processing. Privacy copy identifies the current endpoint as an evaluation service for non-confidential test inputs. NVIDIA's [API trial terms](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf) contain service-specific retention and security exceptions; app erasure does not prove provider erasure. Its [API catalog documentation](https://docs.api.nvidia.com/nim/docs/product) distinguishes prototyping from production arrangements. No paid service or new provider was enabled.
- Overall status: not all 15 findings are closed. Passing the tested flows does not establish Blob disaster recovery, delivered operational alerts, privileged MFA, sustained capacity, provider/deployment interruption recovery or corrected extraction of the original RFP. Billing remains intentionally disabled; local scanning remains dependent on this PC.
- Final disclosure/accessibility patch: lint and full production build (including TypeScript and 46 static pages) passed. No schema change, migration or seed was required.
- Cleanup: the temporary recovery branch br-rough-waterfall-aw8v2yhg and both disposable Mail.tm inboxes were deleted after evidence collection. The production test account and its workspace had already been erased through the app. Production and test,ci branches remain intact.
