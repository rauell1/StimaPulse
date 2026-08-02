# V2 improvement roadmap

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

## External activation gates

These capabilities cannot truthfully be marked operational from repository code alone:

- Regional tariff values require owner-approved utility or regulator sources. Partial placeholder presets remain unavailable for automatic financial use.
- Forecasting, optimization, and pvlib or SAM execution require deployed Python service endpoints. Contracts are ready; the application reports `unavailable` until hosting is configured.
- Real monitoring requires meter or inverter vendor credentials and measured telemetry. V2 will not recreate V1's illustrative live dashboard.
- Billing requires approved plans, prices, tax treatment, and a payment-provider decision.
- Supplier quotation exchange requires participating suppliers and an agreed commercial workflow.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e`. The authenticated Playwright journey is intentionally skipped unless a non-production storage-state file is provided.
