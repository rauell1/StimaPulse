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

Code status: the reviewed tariff import contract and validation gates are implemented.

Activation requires an owner-approved utility or regulator source, source URL, effective period, currency, timezone, complete hourly coverage, and reviewer identity. Expired, overlapping, incomplete, or unreviewed data must not drive financial results.

## Equipment catalog and supplier exchange

Code status: governed catalog validation, dry-run import, versioned storage, lifecycle state, provenance, and controlled activation are implemented.

Run a dry validation first:

```powershell
npm run catalog:import -- .\catalog.json --slug=kenya
```

Activation additionally requires `reviewStatus=reviewed`, a review timestamp, supplier confirmation where values claim confirmed confidence, and the new database migration. Then use `--activate` with the pooled application database URL available only to the process.

Private RFQ and normalized quotation records are implemented. External supplier invitations and attachments remain disabled until participating suppliers, attachment scanning, data retention, notification ownership, and commercial terms are approved. 

**Secure Document Uploads**: Authenticated workspace uploads (e.g. for RFQ documents) are now supported via Vercel Blob. They enforce strict organization isolation and simulate a quarantine/malware scan process before enabling secure downloads. The public contact form collects RFQ details but file uploads are explicitly gated to the authenticated workspace to maintain strict tenancy.

## Monitoring telemetry

The normalized telemetry contract, pending connection records, idempotent interval storage model, quality states, and expected-versus-actual reconciliation are implemented. Live monitoring remains disabled until a meter or inverter provider is selected. Activation requires scoped vendor credentials, site-to-device ownership verification, unit and interval contracts, clock and timezone handling, retention rules, and a documented reconciliation process. Illustrative simulation data must never appear as live telemetry.

## Billing

Billing remains disabled until plan entitlements, prices, tax treatment, invoice ownership, refund and cancellation policies, webhook verification, and a payment provider are approved. Authentication and organization roles must not be treated as paid entitlement checks.

## Production evidence

For every activated integration, retain the approved configuration record, test evidence, rollback procedure, credential owner, and last review date. Secrets belong in the hosting platform, never in source control or report artifacts.
