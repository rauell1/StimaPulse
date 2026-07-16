# SafariCharge V2 Blueprint

## Product promise

SafariCharge V2 moves an engineer, developer, or energy manager from site assumptions to a defensible system decision without exposing the internal complexity of the calculation engine.

## Primary experience

V2 has three destinations:

1. **Overview** — system status, energy flow, four key outcomes, alerts, and the next best action.
2. **Plan** — a guided workflow covering demand, tariff, hardware, simulation, sizing, and economics.
3. **Projects** — saved sites, alternatives, comparisons, reports, and exports.

Settings, administration, catalogs, and advanced engineering controls remain contextual tools rather than primary navigation.

## Architecture decisions

- **Next.js and TypeScript** own the web experience, authentication boundary, project orchestration, previews, and reports.
- **PostgreSQL** stores users, organizations, sites, scenarios, assumptions, and immutable run records.
- **Python services** own optimization, forecasting, scientific validation, and portfolio analysis.
- **Rust is deferred** until an offline Tauri field application or a measured compute bottleneck justifies it.
- **Go is deferred** until high-volume telemetry ingestion becomes a real requirement.

## Engineering rules

1. One canonical unit system and versioned calculation contract.
2. No country, utility, tariff, currency, or emissions factor hardcoded into the engine.
3. Every result records its input assumptions and engine version.
4. Immediate browser previews and authoritative server runs are clearly distinguished.
5. Cross-engine fixture tests must pass before a Python or Rust implementation is accepted.
6. The planning workflow works without AI and degrades clearly when optional services are unavailable.
7. Pages and feature components stay within reviewable boundaries.

## Intended repository shape

```text
apps/web              Next.js product
packages/domain       Types, units, schemas, and calculation contracts
packages/ui           Small reusable interface primitives
packages/fixtures     Reference scenarios and parity expectations
services/optimization Python dispatch and sizing
services/forecasting  Python weather and PV forecasting
services/validation   Python scientific comparison
database              Schema and migrations
```

The first milestone remains a single Next.js application while these boundaries are established. Workspaces are introduced only when the first shared package or Python service exists.

## Migration policy

V1 remains operational. A calculation moves to V2 only after its inputs and units are documented, representative fixtures are captured, V2 matches the agreed tolerance, and failure behavior is explicit.

## Delivery milestones

1. Foundation and design language.
2. Overview, Plan, and Projects shells.
3. Versioned domain contracts and reference fixtures.
4. Deterministic browser preview engine.
5. Authentication, organizations, and project ownership.
6. Python optimization integration.
7. Reports, comparison, and V1 parity validation.
