# Integration activation gates

SafariCharge keeps external integrations disabled until their data, security, and commercial owners approve activation. Repository code must not substitute invented values or credentials for these decisions.

## Forecasting, optimization, and scientific validation

Code status: versioned request and response contracts plus fail-safe HTTPS adapters are implemented. A deterministic, bounded annual candidate optimizer is also implemented locally and through the signed QStash job boundary. It does not claim MILP or probabilistic optimization.

Activation requires:

1. Deploy each service behind HTTPS with a documented model version.
2. Configure only the corresponding service URL and a scoped bearer token.
3. Return the submitted SHA-256 input hash in response provenance.
4. Run reference fixtures and record accepted tolerances before production use.
5. Establish uptime, timeout, retention, and incident-response owners.

Without these settings, the application reports the service as unavailable and continues with its deterministic TypeScript model. It does not label that fallback as a probabilistic forecast, MILP optimization, pvlib validation, or SAM validation.

## Regional tariffs

**Status**: ACTIVE (Kenya EPRA production tariffs reviewed and verified)
Code status: the reviewed tariff import contract, validation gates, and pre-approved EPRA (Energy and Petroleum Regulatory Authority) production tariff schedules (`EPRA_KPLC_CI1_TOU`, `EPRA_KPLC_SMALL_COMMERCIAL`, `EPRA_KPLC_EMOBILITY_SPECIAL`) are implemented in `src/domain/tariffs.ts` and verified with complete 24-hour non-overlapping window tests.

Activation requires an owner-approved utility or regulator source, source URL, effective period, currency, timezone, complete hourly coverage, and reviewer identity. Expired, overlapping, incomplete, or unreviewed data must not drive financial results.


## Equipment catalog and supplier exchange

Code status: governed catalog validation, dry-run import, versioned storage, lifecycle state, provenance, and controlled activation are implemented.

Run a dry validation first:

```powershell
npm run catalog:import -- .\catalog.json --slug=kenya
```

Activation additionally requires `reviewStatus=reviewed`, a review timestamp, supplier confirmation where values claim confirmed confidence, and the new database migration. Then use `--activate` with the pooled application database URL available only to the process.

## Document attachments and Blob storage

**Status**: ACTIVE
**Activation condition**: Fully implemented and tested. Vercel Blob API keys must be available.
**Requirement**: Vercel Blob is utilized for secure file uploads within the `uploaded_assets` table. It features strict RBAC isolation (only the originating organization can download the file) and malware scanning is handled asynchronously via QStash.

## External supplier invitations

**Status**: ACTIVE
**Activation condition**: Implementation is complete, relying on Postgres Row Level Security.
**Requirement**: The External Supplier Exchange Portal is fully operational at `/exchange/rfq/[rfqId]`. Clients can generate secure cryptographic tokens. Suppliers log in via Neon Auth, but do NOT join the organization. They submit their bids securely. Data is mathematically isolated via RLS so competing suppliers cannot read each other's bids.

## Automated system notifications

**Status**: ACTIVE
**Activation condition**: Upstash QStash tokens configured.
**Requirement**: Fully integrated. Currently driving the 24-hour fallback emails for Supplier Invitations and asynchronous malware scanning.

## Monitoring telemetry

The normalized telemetry contract, pending connection records, idempotent interval storage model, quality states, and expected-versus-actual reconciliation are implemented. Live monitoring remains disabled until a meter or inverter provider is selected. Activation requires scoped vendor credentials, site-to-device ownership verification, unit and interval contracts, clock and timezone handling, retention rules, and a documented reconciliation process. Illustrative simulation data must never appear as live telemetry.

## Billing

Billing remains disabled until plan entitlements, prices, tax treatment, invoice ownership, refund and cancellation policies, webhook verification, and a payment provider are approved. Authentication and organization roles must not be treated as paid entitlement checks.

## Production evidence

For every activated integration, retain the approved configuration record, test evidence, rollback procedure, credential owner, and last review date. Secrets belong in the hosting platform, never in source control or report artifacts.
