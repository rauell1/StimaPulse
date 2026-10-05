# Security hardening, 5 October 2026

The urgent findings from the production-readiness review are addressed in code. These changes have not been deployed or verified against the production Neon roles.

## Changes

- The PWA caches only same-origin public shell assets and immutable Next assets. HTML and unknown/API routes never fall back to private caches. Activating the new worker deletes previous StimaPulse caches; sign-out also purges them. Offline support is a public fallback, not an authenticated document store.
- Organization switching writes `StimaPulse-org-v2` at `/`, after membership verification, and expires the old `/workspace` cookie. Existing workspace requests can read the legacy preference until the user switches again; APIs use the new root preference.
- Supplier invitation/audit creation and invitation consumption/quotation insertion use single atomic PostgreSQL statements compatible with the Neon HTTP driver. The statements recheck ownership, status, email, expiry and RFQ deadline. Quote consumption rolls back if insertion fails. Infrastructure errors return 503; actual unique conflicts return 409.
- Daily maintenance closes RFQs by `closes_at`, preserving null/future deadlines. Database update errors are reported as task failures.
- Optimization captures validated inputs, an assumption-set ID, input hash, engine version, currency, reviewer, date and price source in the existing JSON problem record. New studies require user-reviewed unit costs. Execution and comparisons use the frozen input, never the scenario's current assumptions. Reruns retain provenance; legacy/unverifiable studies cannot execute and are identified on their results page. Workers acquire queued studies atomically to prevent duplicate computation.
- Migration `0029_security_isolation` removes recursive membership policies. Narrow SECURITY DEFINER functions with fixed search paths read membership and active-organization state. Public execution/schema privileges are revoked; only `authenticated` receives usage/execute. Select and mutation policies are separate: viewers cannot write, and external suppliers can only read their own quotes through direct authenticated SQL. API writes still use server-side RBAC and a server database connection.
- Both Python services require a scoped `DECISION_SERVICE_TOKEN` of at least 16 characters except for `/health`. They bound request bytes, request-body read time and simultaneous work. Optimization caps interval count and rejects nonfinite battery/grid parameters. Blocking scientific/solver work runs in FastAPI's thread pool; internal exception messages are not exposed. Unimplemented forecast, sizing and validation routes report unavailable rather than fabricated success.
- Assistant requests reject system roles and unsupported attachment types, bound bytes/aggregate text, allow the SDK's text/step markers, and pass request cancellation upstream.
- A targeted esbuild override replaces vulnerable migration-tooling esbuild while preserving drizzle-kit and Next versions. No audit assertions were suppressed.

## Validation

- Lint and TypeScript checks passed.
- Compile-only production build passed with inert repository CI settings; no real database migrations/seeds were run by that build.
- Vitest: 872 passed, 20 skipped. Skips include the opt-in database suites when run without a database URL.
- Separate real PostgreSQL run: six security integration tests passed, including eight concurrent quote submissions, rollback on duplicate supplier insertion, RFQ deadline behavior, and owner/viewer/supplier/foreign-tenant queries under a non-bypass role. All 30 migrations applied in a disposable PostgreSQL 18 database. The test-only auth function uses a session identity setting; production retains Neon's existing `auth.user_id()`.
- Schema generation reports no migration drift after the dependency override.
- Script tests: 15 passed.
- Optimization Python tests: 11 passed, including the six solver fixtures and authentication/oversize/overload/health checks.
- Scientific-service security tests: four passed using the optimization environment's FastAPI/Pydantic dependencies. This validates the ASGI boundary and disabled contracts, not pvlib output or the complete scientific Docker image.
- CI now includes a disposable PostgreSQL 16 role/atomicity/deadline job and both Python security suites. Remote Actions execution and branch-protection settings have not been observed in this task.

## Remaining dependency advisory

After the esbuild remediation, npm audit reports zero moderate and five high entries. The five entries are one braces denial-of-service advisory (`GHSA-vfj7-8cjw-p6xm`) propagated through the Next ESLint glob tooling. `npm audit --omit=dev` has no findings. The newest published braces version checked in this task was 3.0.3 and is affected; there was no compatible patched release. npm's proposed automatic fix downgrades eslint-config-next to 14.2.35, conflicting with this Next 16 project, so it was not applied. Keep lint tooling isolated from untrusted glob input and require a compatible upstream patch or a separately reviewed replacement before claiming the full dependency gate is green. The existing CI audit continues to fail on high findings.

## Rollout and remaining production evidence

1. Rehearse migration 0029 on an isolated Neon branch. The function owner must own/bypass RLS on the membership and organization tables, and the application role must not be able to replace the functions or the managed auth identity function. Verify role/grant/bypass metadata and the exact owner/viewer/supplier checks using Neon's real identity path. An owner/BYPASSRLS application connection still relies on server-side authorization; this migration does not magically inject per-user SQL identity into that connection.
2. Deploy the application and ensure the new worker activates. Test user A sign-out/user B sign-in followed by offline navigation, and organization B upload/invite/chat calls. Live authenticated browser tests were not available in this cloud task.
3. Create new optimization studies with reviewed project costs. Do not backfill historical studies with today's scenario assumptions. Their provenance cannot be reconstructed safely from mutable state.
4. Configure service bearer tokens securely and use HTTPS/private ingress. `OPTIMIZATION_SERVICE_URL` is a full decision endpoint URL; the Python `/api/v1/optimize` route is a dispatch reference with a different contract. `/api/v1/decision-optimize` returns explicit unavailable until a versioned sizing adapter is implemented. The scientific forecast/optimization/validation contracts similarly remain unavailable. Do not activate or advertise them as independently validated decision engines.
5. Complete the previously documented always-on scanner/alerting arrangement, live Blob restore and preview rollback drills, staging load tests, independent numerical validation and current production binding checks. No deployments, cloud resource changes or production writes occurred here.
6. The review's later P2 work remains separate: atomic usage quotas, durable dispatch/recovery, resumable erasure, production consent receipts, current tariff/FX evidence, and migration/release separation. They are not represented as completed by this urgent-fix batch.
