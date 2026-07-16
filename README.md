# SafariCharge V2

A focused planning workspace for solar, battery storage, and EV infrastructure across Africa.

V2 combines the calmer product direction explored in the Arena prototypes with strict engineering boundaries and validated migration from the existing SafariCharge application.

## Current status

The repository contains the initial design foundation and product architecture. The first application milestone will introduce three destinations: Overview, Plan, and Projects.

Read [V2_BLUEPRINT.md](./V2_BLUEPRINT.md) before adding product features or backend services.

## Local checks

```bash
npm install
npm run lint
npx tsc --noEmit
npm run build
```

The development server will be introduced into the shared bootstrap flow after cloud linking and environment requirements are defined. The static foundation currently requires no database, authentication provider, Python service, or Rust toolchain.

## Stack policy

- Next.js, React, and TypeScript for the web product.
- PostgreSQL for durable project data once persistence is introduced.
- Python for optimization, forecasting, and scientific validation.
- Rust only for a measured compute bottleneck or a future offline Tauri application.
- No country, utility, tariff, currency, or emissions assumptions may be hardcoded into the calculation engine.
