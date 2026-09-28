# Launch readiness evidence

Audit date: 2026-09-28. Baseline: eb1cc5d. This is an active evidence ledger, not launch approval. Implementation and verification are independent. PASSED means only the named check passed; FAILED means an observed check failed; UNVERIFIED means evidence is absent. Existing evidence is not a fresh pass. No paid resources, new AI providers, customer deletion, production restore, public signup or billing activation are authorized by this tracker.

## 1. File security

- Implementation: Implemented. real ClamAV protocol, lease-bound verdicts, quarantine/download gates and automatic clean-PDF analysis remain in place. New storage paths are bound to tenant and uploader.
- Verification: PASSED: scanner protocol (5 tests), quarantine and file-route automated tests. UNVERIFIED: user-side restart/startup and always-on availability.
- Reproduce: `npm test -- src/lib/uploads; node --test scripts/scan-worker/*.test.mjs`.
- External prerequisites: User-side upload, stop/restart and sign-in startup; always-on free host and monitoring.

## 2. Full user journey

- Implementation: Partial: upload binding, exhausted-analysis UI, explicit review-before-Auto-fill guidance and readable retry failures improved; existing calculation/save/report flows retained.
- Verification: PASSED: focused route and state tests. UNVERIFIED: full real-user signup-to-report journey and inbox flows.
- Reproduce: `npm run test:e2e -- e2e/authenticated-workspace.spec.ts`.
- External prerequisites: Disposable verified account, inbox, workspace and scanner online; signup through report including retries.

## 3. Tenant isolation

- Implementation: Implemented. resolveActor excludes suspended organizations; download/extraction now use it and return 404 for foreign resources. Upload completion rejects foreign user/workspace paths before storage access.
- Verification: PASSED: direct handler tests for changed/foreign ownership and unauthenticated access. UNVERIFIED: two-account live isolation; integration suite skipped without disposable DB.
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

- Implementation: Documented disposable restore and application rollback procedure in RECOVERY_AND_OPERATIONS.md. No restore was executed.
- Verification: UNVERIFIED: backup configuration, history window, Blob recoverability, restore drill and measured RPO/RTO.
- Reproduce: `Read docs/CUTOVER_RUNBOOK.md and docs/DEPLOYMENT.md`.
- External prerequisites: Read-only backup configuration access and authorized disposable restore target; never production.

## 7. Abuse/capacity

- Implementation: Implemented. shared 10 uploads/hour/workspace, 20 requested analyses/hour/workspace, 3 attempts/file, public calculation limits, existing login/assistant limits. Paid gateway fallback disabled when NVIDIA unavailable. Public AI diagnostic endpoint returns 405.
- Verification: PASSED: rate-limit failure-closed and retry-budget tests. UNVERIFIED: real quota exhaustion, sustained load and live concurrent database claims.
- Reproduce: `npm test -- src/lib`.
- External prerequisites: Disposable load target and free-quota outage/concurrency checks; auth provider login limits.

## 8. Authentication

- Implementation: Implemented. managed auth lifecycle retained; privileged mutations require verified email; public signup gate unchanged.
- Verification: PASSED: auth cookie/guard tests and public sign-in keyboard/label checks. UNVERIFIED: verification/recovery delivery, expiry/logout/invitations/role changes and provider-supported privileged MFA.
- Reproduce: `npm run test:e2e -- e2e/authenticated-workspace.spec.ts`.
- External prerequisites: Two test accounts/inboxes; provider configuration for verification, recovery, sessions, invitations, roles and privileged MFA.

## 9. Privacy/retention

- Implementation: Implemented. retention deletes Blob first, preserves references on failure; sole-member deletion cleans uploaded files, report files and water documents before DB cascades; platform audit records included in account erasure. Privacy page discloses extracted content, NVIDIA recipient, scanner and retention behavior.
- Verification: PASSED: mocked successful deletion and storage-failure preservation. UNVERIFIED: live complete related-data deletion, backup expiry and provider retention; shared workspace data remains for other members.
- Reproduce: `npm test -- src/features/account-deletion src/app/api/cron/daily-maintenance`.
- External prerequisites: Disposable blob/database deletion test; provider retention confirmation including backups.

## 10. Operations

- Implementation: Implemented. job backlog/failure counts on admin health, honest configuration labels, cron partial failures return 503, prompt/extraction redaction, public AI stack-leaking diagnostic removed. Operations runbook added.
- Verification: PASSED: redaction and cron failure tests. UNVERIFIED: delivered external alerts, scanner-offline alert, uptime monitor and support inbox delivery.
- Reproduce: `npm test -- src/lib/observability`.
- External prerequisites: Alert recipient and uptime service; demonstrate failed-job alert and scanner outage notification.

## 11. Product readiness

- Implementation: Implemented. retry-exhaustion and extraction-review messaging, labeled banner input, truthful feature-flag and health copy.
- Verification: PASSED: 22 production desktop/mobile public checks (homepage/navigation/keyboard/sign-in/overflow). UNVERIFIED: authenticated mobile journey, empty/error states across all features and email delivery.
- Reproduce: `npm run test:e2e`.
- External prerequisites: Browser runtime, disposable authenticated sessions and inbox; mobile/keyboard/error/empty-state review.

## 12. Billing

- Implementation: Implemented. billing routes remain disabled; no payment configuration or activation performed.
- Verification: PASSED: existing billing disabled and route suites. UNVERIFIED: provider webhooks/idempotency/entitlements/cancellation/failure handling; charging must stay disabled.
- Reproduce: `npm test -- src/lib/billing`.
- External prerequisites: Keep disabled; sandbox webhook/idempotency/plan/cancellation/failure evidence required before enabling.

## 13. Background analysis

- Implementation: Implemented. atomic database attempt increment/cap, existing lease/stale recovery and attempt-bound publication, suspension gate on claims/publication, truthful refused-claim response.
- Verification: PASSED: interrupted/exhausted/failed/successful analysis state tests. UNVERIFIED: live deployment/provider interruption and concurrency drill. Recovery is user retry, not a durable automatic analysis queue.
- Reproduce: `npm test -- src/lib/jobs/document-analysis.test.ts`.
- External prerequisites: Disposable provider/deployment interruption drill; recovery without duplicate publication.

## 14. RFP accuracy

- Implementation: No independent extraction comparison performed. Repository file search found no original Aga Khan PDF. Generation success is not accuracy evidence.
- Verification: UNVERIFIED: source-vs-saved-extraction comparison, numeric units, deadlines, requirements and omitted fields.
- Reproduce: `Compare saved structured extraction field by field with source PDF`.
- External prerequisites: Original Aga Khan Mombasa EV Charging Infrastructure RFP and saved extraction; NVIDIA only authorized recipient.

## 15. Honest availability

- Implementation: Implemented. simulated scan remains disabled, impersonation disabled server-side and in UI, feature-flag page marks runtime toggles unavailable, configured credentials are not shown as live verification, paid fallback disabled.
- Verification: PASSED: disabled-path/security tests and public smoke checks. UNVERIFIED: complete authenticated advertised-feature review.
- Reproduce: `npm test -- src/lib/billing src/lib/uploads src/app/(dashboard)/workspace/admin`.
- External prerequisites: Review advertised functionality against live behavior; scanner startup remains unverified.


## Execution evidence and limits

- Baseline working tree was clean; HEAD and fetched origin/main both eb1cc5d. No scanner token was read, replaced or written.
- Public browser command: E2E_BASE_URL=https://energymonitoringdashboard.vercel.app npx playwright test e2e/public-accessibility.spec.ts e2e/public-homepage.spec.ts --reporter=list. First sandbox run FAILED due to ERR_NETWORK_ACCESS_DENIED; authorized network rerun PASSED 22/22. These checked the existing production deployment, not the new local code.
- Initial local build FAILED environment validation (missing auth cookie secret, then Redis). CI-style inert placeholders allowed build verification; no production secrets were overwritten and build:ci performs no migration/seed.
- Latest full suite and build results are recorded below after final edits. Eight integration tests require a disposable TEST_DATABASE_URL and remain skipped/unverified.
- Migration 0026 adds the analysis retry counter. Migration 0027 adds platform audit events. Schema snapshots committed with migrations; deployment must apply both before new runtime serves traffic.
- Recovery/deletion/privacy caveat: external storage deletion is not transactional with database deletion. On failure references remain for retry; an already deleted Blob cannot be undone by a later DB rollback. Concurrent workspace ownership changes and related-data cleanup still need a disposable live drill.
- Remaining external requirements: two disposable verified users and controlled inboxes; original RFP plus saved extraction; backup/provider configuration access and a free disposable restore target; witnessed scanner sign-in/startup; always-on free scanner host; delivered monitoring/support alerts; provider retention and privileged MFA confirmation. Do not enable registration or billing to fabricate these checks.

### Final local verification, 2026-09-28

- PASSED: npm test -- --reporter=dot: 805 passed, 8 skipped, 99 test files passed and 2 integration files skipped.
- PASSED: node --test scripts/scan-worker/*.test.mjs: 5 protocol tests. These are protocol tests, not a fresh live ClamAV/EICAR scan.
- PASSED: npm run lint, migration drift generation (no schema changes), git diff --check, and npm run build:ci with inert CI-style environment values. Build completed all 46 static pages.
- Admin page access also requires verified email; provider-side MFA remains unverified.
- Local logs are retained in ignored work/launch-readiness/. They contain no supplied credentials or customer documents.
- Deployment verification will be appended after the authorized push.
