# SafariCharge decision platform

This document defines the implemented boundary for the seven-phase product expansion.

## Phase 1: Decision Engine 2.0

Implemented:

- Versioned annual contract with 15, 30, and 60-minute resolution.
- Chronological PV, load, EV, battery, grid, outage, and generator dispatch.
- Monthly summaries, seasonal energy prices, demand and fixed charges.
- PV and battery calendar degradation, equivalent cycles, emissions, and lifecycle cost.
- Conservation enforcement and deterministic tests at hourly and 15-minute resolution.
- Existing authoritative runs now persist an annual summary while retaining the instant representative-day preview.
- Full interval arrays are intentionally excluded from database JSON rows and belong in immutable artifacts.

Current evidence limitation: existing scenarios are bridged into 8760 inputs by explicitly repeating their representative day. This is labeled `representative-day-repeat`; it is not a TMY, measured annual load, P50, or P90 forecast. Imported TMY and measured annual-series UX remains an external-data activation item.

## Phase 2: Governed market data

Implemented:

- Versioned, source-backed, effective-dated market-data records.
- Draft, review, approval, rejection, and supersession states.
- Approval requires complete records, reviewer identity, and review time.
- Overlapping approved records are rejected by the domain resolver.
- Tenant-scoped persistence and privileged approval policy.

No utility value is activated merely because a record was submitted.

## Phase 3: Explainable optimization

Implemented:

- Multi-objective candidate search for lifecycle cost, resilience, emissions, and balanced decisions.
- CAPEX, renewable-fraction, and unserved-energy constraints.
- Ranked feasible and rejected alternatives with binding-constraint explanations.
- Persisted studies and signed, retrying, deduplicated QStash execution with inline local fallback.

The current search is deterministic enumeration with bounded candidate sets. It does not claim MILP or probabilistic optimization.

## Phase 4: Mobility and productive use

Implemented:

- Fleet/depot scheduling by departure urgency, charger capacity, vehicle power, and site limit.
- Vehicle departure SOC and charging shortfall reporting.
- Persisted vehicle, charger, swap-cabinet, and transformer assets.
- Seasonal solar-pumping demand, safe-yield constraint, energy use, water shortfall, and tank-autonomy sizing.

## Phase 5: Project finance

Implemented:

- Cash, loan, lease, PPA, energy-as-a-service, pay-as-you-drive, and battery-as-a-service contracts.
- Debt service, DSCR, project NPV, equity cashflow, and risk-case evaluation.
- Tenant- and scenario-scoped finance-case persistence.

Tax, FX, and lender-specific covenants require approved market inputs before they can be presented as sourced results.

## Phase 6: Private procurement

Implemented:

- Scenario-scoped private RFQs and supplier quotations.
- Quote currency normalization through an explicitly supplied exchange rate.
- Completeness, specification-deviation, compliance, price, lead-time, and warranty comparison.
- Award-ready persistence model and audit-capable organization permissions.

Supplier invitations, attachments, notifications, and commercial activation remain gated on participating suppliers and file-scanning infrastructure.

## Phase 7: Operational evidence

Implemented:

- Vendor-neutral normalized telemetry contract for power, storage, EV, pump, and water signals.
- Provider adapter interface, connection ownership records, idempotent interval storage, and data-quality states.
- Expected-versus-actual reconciliation, completeness, staleness, solar performance, and grid-import variance.
- Pending connection workflow that does not claim connectivity before credentials and ownership are verified.

Live Victron, OCPP, or other vendor connections remain inactive until credentials, retention, reconciliation, and incident owners satisfy `INTEGRATION_GATES.md`.

## Verification commands

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```
