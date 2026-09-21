# SafariCharge - Product Roadmap & Strategic Plan (Q4 2026)

## Product Context & Vision
- **Product:** SafariCharge - Solar simulation & institutional energy planning platform for African markets.
- **Production URL:** `solar.rauell.systems`
- **Core Capability:** Deterministic, tariff-aware PV + battery + EV charging simulation with decision-ready reports (PDF/JSON).
- **Target Users:** EPC contractors, project developers, mini-grid operators, commercial EV fleet owners, and institutional clean-energy investors in Kenya and wider East Africa.
- **Current Stack:** Next.js (App Router, TypeScript, React 19), Python (simulation & optimization engines), PostgreSQL / Neon DB (tenancy, persistent immutable runs, water records, AI analysis), Upstash Redis / QStash (idempotency, queues, rate limits), Tailwind CSS, deployed on Vercel.
- **Repository:** `github.com/rauell1/safaricharge-v2`

---

## Immediate Action Items (Priority Order)

### 1. Progressive Web App (PWA) Conversion - Due Oct 1 (Completed & Merged)
- **Objective:** Enable mobile-first and unreliable-connectivity field usage for engineers and contractors across East African project sites.
- **Manifest:** App name, icons (16x16 up to 512x512 maskable), theme color (`#13241F`), background color (`#F5F4ED`), `display: standalone`, shortcuts for "New Project", "Run Simulation", and "Field Guide".
- **Service Worker:** Native, high-performance service worker:
  - Cache-first strategy for static assets (scripts, stylesheets, fonts, icons).
  - Network-first strategy with offline fallbacks for pages and navigation.
  - Branded offline fallback experience (`/offline.html`).
  - Background synchronization readiness for pending simulation requests.
- **Client UX:** Discrete install prompt banner (`beforeinstallprompt`), offline connectivity badge (`navigator.onLine`), and non-intrusive service worker update lifecycle.

### 2. Battery Health Score Module - Due Oct 8 (Completed)
- **Objective:** Quantify electrochemical degradation, residual life, and economic cost of battery cycling under harsh African operating conditions.
- **Inputs:** Battery specifications (chemistry, capacity, C-rate, DoD limit, manufacturer cycle life curves), operating profile (daily cycling, depth, ambient temperature, charge/discharge rates), and TOU tariff schedule.
- **Analytical Model:** Rainflow cycle counting + Arrhenius thermal degradation + calendar aging equations &rarr; capacity retention vs. operating years, Remaining Useful Life (RUL), and levelized cost-per-kWh-throughput.
- **Outputs & Delivery:**
  - Health Score index (0-100 scale).
  - Interactive multi-year degradation curve with replacement-year markers.
  - Sensitivity analysis toggles (DoD thresholds, ambient temperatures, charging C-rates).
  - Integrated tab in simulation results, dedicated section in client PDF proposals, and public API endpoint `/api/v1/battery/health`.

### 3. Public API Documentation & Developer Portal
- **Objective:** Enable third-party EPC tools, CRM workflows, and mini-grid management platforms to integrate SafariCharge simulation engines.
- **Specification:** Comprehensive OpenAPI 3.1 schema covering:
  - `/api/v1/projects` (CRUD operations for energy projects)
  - `/api/v1/simulations` (Deterministic dispatch and hourly energy runs)
  - `/api/v1/components` (Solar PV, BESS, inverter, and pump catalog)
  - `/api/v1/tariffs` (KPLC, Umeme, TANESCO, and custom TOU rates)
  - `/api/v1/reports` (Immutable PDF and JSON export triggers)
  - `/api/v1/battery/health` (Electrochemical aging evaluations)
- **Hosted Portal:** Swagger UI at `/api/docs` and Redoc documentation at `/api/redoc`.
- **Security & Features:** Bearer JWT authentication, Upstash rate limits, idempotency keys, webhook event delivery (`simulation.completed`, `report.ready`), plus interactive TypeScript and Python SDK examples.

### 4. Borehole & Solar Water Pumping Module - New Vertical
- **Objective:** Serve agricultural, community, and commercial solar water pumping projects across Kenya and the Arid and Semi-Arid Lands (ASAL) regions.
- **Engineering Inputs:** Borehole total depth, static water level, dynamic drawdown level, yield test recovery curves, pump head vs. flow (Q-H) curves, solar PV array capacity, elevated tank storage volume, and hourly water demand profiles.
- **Hydraulic-Solar Simulation:** Hourly solar irradiance &rarr; pump MPPT electrical power match &rarr; dynamic head calculation &rarr; flow rate &rarr; tank water balance &rarr; unmet water demand. Includes optional diesel genset hybrid dispatch.
- **Outputs:** Solar fraction (%), Levelized Cost of Water (LCOW per m³), tank autonomy days, daily pump runtime, diesel fuel consumption, and itemized CAPEX/OPEX breakdown.
- **UI Architecture:** New workspace project type "Solar Water Pumping", reusing shared PV/inverter component catalogs and extending the water engineering records workflow.

---

## Tech Debt & Platform Enablers (In Parallel)
1. **Simulation Determinism Lock:** Pin dependency baselines, maintain golden master JSON snapshots across 10 canonical African commercial/industrial reference projects.
2. **Modular Regional Tariff Engine:** CSV and JSON tariff ingestion for KPLC, Umeme (Uganda), TANESCO (Tanzania), supporting complex TOU windows, demand charges, and net-metering structures.
3. **African Distributor Component Catalog:** Seed and maintain 200+ vetted equipment records with regional distributor references (Jinko Solar, Deye, Victron Energy, Grundfos, Lorentz).
4. **Multi-Project Team Workspaces:** Multi-tenant organization switching, invite tokens, domain-level onboarding, role-based access control (RBAC), and shared component libraries.

---

## Success Metrics (Q4 2026 Target)
- 50+ registered institutional users; 10+ active paid pilot deployments.
- 5+ EPC and engineering firms actively utilizing the API for client proposal generation.
- Battery Health Score cited in 3+ commercial project bankability and feasibility studies.
- Progressive Web App install rate exceeding 15% of mobile engineering sessions.
