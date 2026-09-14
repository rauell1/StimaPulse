# V2 improvement roadmap

> Historical record. For the current deployed architecture, CI and release procedure, use [CURRENT_STATE.md](./CURRENT_STATE.md) and [DEPLOYMENT.md](./DEPLOYMENT.md). Version numbers and test counts below describe the original review.

This roadmap records the implementation boundary for the broad V1-informed improvement program. Sign-up and account-recovery form work is excluded by owner request.

## Implemented in the current feature branch

- Reproducible persisted 60-day outlook with 7, 14, 30, and 60-day report views.
- Buyer investment case using only immutable run results.
- Print and PDF page-break improvements.
- Measured 15, 30, or 60-minute demand CSV ingestion with timezone, gap, duplicate, unit, and range validation.
- Structured recommendation explanations and sizing sensitivity comparisons.
- Reviewed tariff import contract requiring provenance, effective dates, approval, and complete hourly coverage.
- Versioned forecasting, optimization, and pvlib or SAM validation contracts with explicit unavailable states.
- Nonce-based script CSP, while retaining inline style support until legacy style attributes are removed.
- Playwright public hydration and CSP checks in CI, plus an authenticated non-production workspace journey when `E2E_AUTH_STORAGE_STATE` is supplied.
- Governed equipment catalog imports with lifecycle metadata, provenance, strict dry runs, and review-gated activation.
- Fail-safe HTTPS adapters for forecast, optimization, and scientific-validation services with input hashes and response provenance checks.
- Verified multi-organization switching and a persisted-run portfolio summary.
- Desktop and mobile browser coverage for public keyboard access, labeled controls, CSP hydration, and horizontal overflow.
- Improved public and workspace UX with WCAG 2.1 AA targets (landmarks, focus indicators).
- Extended public assessment request intake via contact form, capturing key project details.
- Secure file uploads via Vercel Blob with strict RBAC organization isolation and QStash malware scanning.
- External Supplier Exchange Portal enabling private procurement via cryptographic invites and mathematically isolated supplier quote submissions.
- Domain Auto-Join magic onboarding allowing coworkers to seamlessly group into the same organization workspace based on their corporate email domain.
- Supplier invitations use validated email input, hashed bearer tokens, verified-email binding, rate limits, transactional quote submission, and one-quote-per-supplier database enforcement.
- Billing routes fail closed, including all nested M-Pesa callbacks, until provider authentication and reconciliation are approved.

## External activation gates

These capabilities cannot truthfully be marked operational from repository code alone:

- Regional tariff values require owner-approved utility or regulator sources. Partial placeholder presets remain unavailable for automatic financial use.
- Forecasting, optimization, and pvlib or SAM execution require deployed service endpoints. Contracts and adapters are ready; the application reports `unavailable` until hosting is configured.
- Real monitoring requires meter or inverter vendor credentials and measured telemetry. V2 will not recreate V1's illustrative live dashboard.
- Billing requires approved plans, prices, tax treatment, and a payment-provider decision.
- Coverage thresholds require the `@vitest/coverage-v8` package; add them when registry access is available and establish a measured baseline before making them blocking.

See `docs/INTEGRATION_GATES.md` for the concrete data, security, ownership, and verification requirements for each activation.
See `docs/BUSINESS_STRATEGY_MBA_RESOURCE_ANALYSIS.md` for the commercial translation of MBA strategy, supply chain resilience, tariff gate alignment, and GTM milestones.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e`. The authenticated Playwright journey is intentionally skipped unless a non-production storage-state file is provided.

