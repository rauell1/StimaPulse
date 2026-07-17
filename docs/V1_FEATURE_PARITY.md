# V1 → V2 Feature-Parity Matrix

Phase 0 deliverable (2026-07-17). Grounded in the V1 repository at commit `811abf4` (read-only inspection; V1 has uncommitted local changes in `src/app/demo/page.tsx` and `next-env.d.ts` which were preserved untouched).

Status labels: **Implemented in V2** · **Planned (phase)** · **Deferred** · **Dropped (with reason)**.

## V1 route/feature inventory

V1 top-level app routes: `admin`, `ai-assistant`, `auth`, `component-knowledge-base`, `configuration`, `dashboard`, `demo (+battery/ev/grid/solar)`, `export`, `financial`, `landing`, `live-results`, `login`, `onboarding`, `pricing`, `recommendation`, `signup`, `simulation`, `site-setup`, `sizing`.

V1 API routes: `admin/stats`, `audit`, `auth (register/forgot/reset/[...nextauth])`, `battery-modules`, `component-library`, `dvshave-harness`, `engine-output`, `export-report`, `forecast`, `formal-report`, `health`, `irradiance-presets`, `locations`, `optimize`, `profile`, `safaricharge-ai`, `scenarios (+[id])`, `simulation (+financial/grid)`, `sizing-catalog`, `user-preferences`.

## Product-capability matrix

| # | V1 capability | V1 evidence | V2 disposition | Target phase |
|---|---|---|---|---|
| 1 | Auth: NextAuth + Supabase, register/forgot/reset | `src/app/api/auth/*` | **Replaced** by Neon Auth (implemented); recovery/verification/session UI planned | 1–2 |
| 2 | Onboarding / site setup | `onboarding`, `site-setup` routes | Folded into Plan step 1 (Site & location) | 2 |
| 3 | Dashboard (live energy view) | `dashboard`, `live-results` | Becomes **Overview** (decision-focused, no fake live data) | 2 |
| 4 | Simulation engines (solar, battery, inverter, grid, EV, financial, powerFlow, time) | `src/simulation/*.ts` + 8 test files | **Port** into versioned browser-preview engine + server engine, with corrections (below) | 3, 5 |
| 5 | Physics engine / KPI layer | `src/lib/physics-engine.ts` (664 L), `engineeringKpis.ts` (232 L, tested) | Port selectively into domain engine | 3 |
| 6 | Sizing (auto-sizing wizard, PV sizing, cable sizing, microinverter calc, financial engine) | `src/lib/sizing/*`, `src/lib/auto-sizing-wizard.ts`, `pv-sizing.ts` | Port as Plan "Simulation & sizing" step; cable checks as contextual engineering checks | 3, 5 |
| 7 | Financial: NPV/IRR/LCOE/payback, degradation, lifecycle | `src/lib/sizing/financialEngine.ts`, `financial-dashboard.ts`, `battery-economics.ts`, audit doc "v1.0 implemented" | Port with tested definitions; currency-agnostic | 3 |
| 8 | Tariffs (versioned KPLC profiles) | `src/lib/tariff.ts`, `tariff-config.ts` | **Generalize** into `regional_presets`/`tariff_profiles` data records; KPLC becomes one Kenya preset | 1, 3 |
| 9 | Locations dataset (Africa + Kenya irradiance) | `africa-locations-data.ts`, `kenya-irradiance-data.ts`, `irradiance-presets` API, `africa_locations` table | Port as seeded regional data with provenance fields | 1, 3 |
| 10 | NASA POWER integration | `src/lib/nasa-power-api.ts` (hourly baseline per audit) | Port server-side with caching; degraded state when unreachable | 5 |
| 11 | Forecasting (Python: solar/load forecasters + TS client) | `forecasting/*`, `python/forecast_service`, `src/lib/services/forecastService.ts` | Port as optional Python service with versioned contract + deterministic fallback | 5 |
| 12 | Optimization (Python optimizer blocks + TS client) | `python/optimizer_service/*` (has tests), `optimizer-client.ts` | Port as optional Python service, queued authoritative runs | 5 |
| 13 | Scientific validation (pvlib/SAM harness) | `python/validation_service`, `validation/harness` | Port as parity-test harness (CI/dev tool, not user-facing) | 6 |
| 14 | Scenario save/load | `saved_scenarios` table, `api/scenarios` | Becomes scenarios + versioned assumption sets | 4 |
| 15 | Simulation run snapshots | `simulation_runs`, `sizing_project_*`, `sizing_simulation_logs` tables | Becomes immutable `calculation_runs` | 4–5 |
| 16 | Scenario comparison | `recommendation`, dashboard compare UI | Projects → side-by-side comparison | 4 |
| 17 | Recommendation engine | `recommendation-engine.ts` (775 L) | Port logic; every recommendation must state its "why" | 3, 5 |
| 18 | Reports/exports (formal report, export-report, jszip) | `report-generator.ts`, `reportService.ts`, `api/formal-report` | Rebuild from persisted authoritative runs; background jobs + object storage | 6 |
| 19 | Component catalogs (battery modules, solar components) | `battery_modules`, `solar_components_catalog`, `component_assets` tables + APIs | Port as seeded catalogs, contextual (not primary nav) | 4–5 |
| 20 | Component knowledge base | `component-knowledge-base` route, MDX editor | **Deferred** — content tool, not core decision flow | — |
| 21 | AI assistant + AI cache | `ai-assistant`, `safaricharge-ai` API, `ai_*` tables, openai dep | **Deferred** — product must work without AI; revisit post-parity as explain-results assistant | — |
| 22 | Admin panel + stats | `admin` route, `api/admin/stats` | Replaced by org administration (contextual); usage stats deferred | 4 |
| 23 | Audit log | `audit_log` table (security-hardening migration) | Port as `audit_events` | 1, 4 |
| 24 | User preferences | `user_preferences` table + API | Port (user/org preferences) | 4 |
| 25 | Pricing page / subscription fields | `pricing` route, `profiles.plan/subscription_status` | **Dropped for now** — no billing integration exists in V1 beyond fields; revisit as business decision | — |
| 26 | Demo pages (battery/ev/grid/solar) | `src/app/demo/*` | **Dropped** — superseded by Plan's live preview; keep fixtures as tests | — |
| 27 | Rate limiting / security utils | `rate-limiter.ts`, `security.ts`, `external-upload-guard.ts` | Superseded by V2 equivalents (distributed limiter planned) | 1–5 |
| 28 | i18n (next-intl) | dep present | **Deferred** — locale-aware formatting required (Phase 2), full translation later | — |
| 29 | Workflows (user-signup) | `workflows/user-signup.ts` | Re-evaluate on Neon Auth events | 4 |

## Mandatory engineering corrections (from prompt + V1 audit docs)

V1's own `SCIENTIFIC_TECHNICAL_AUDIT_2026-04-10.md` and `ENGINEERING_ISSUES_V2_2026-04-10.md` document the known gaps. Verified in source:

| Correction | V1 state (evidence) | V2 requirement |
|---|---|---|
| Battery SOC persistence | `batteryEngine.ts` does thread `prev → next` state (rainflow buffer, Peukert efficiency); the documented static-SOC bug is in the **display/demo path**, which Option B's engine comment corroborates ("original repo's bug where battery SOC stayed static") | Single state path: charts render from the same persisted engine output that updates SOC |
| Currency coupling | `KES` hardcoded in 12 lib/simulation files incl. `batteryEngine.ts` (`BATTERY_REPLACEMENT_COST_KES_PER_KWH = 25000`, `marginalLcos: KES/kWh`) | All money in the engine is currency-tagged minor units; costs arrive as inputs from regional presets |
| Tariff coupling | KPLC-specific tariff profiles | Tariff structure (ToU windows, demand charges, taxes, export rules) is a versioned data record |
| Dispatch vs. tariff/EV | audit: EV/load calibration limited; dispatch not tariff-window-aware | Tariff-aware dispatch; EV sessions with arrival/departure windows, not solar-hour convenience |
| Energy conservation | no explicit conservation assertion found in engine tests | Every run asserts conservation within documented tolerance |
| Financial consistency | audit: "directionally useful, not finance-grade" | Tested NPV/IRR/LCOE definitions; no mixing of daily/annual/nominal/discounted values |
| Feed-in defaults | Option B defaults feed-in to 0 with a Kenya comment; V1 varies | Default comes from the regional preset, warning when absent |

## Calculation-parity fixture matrix (to be built in Phase 3, verified through 6)

| Fixture | Exercises | Reference sources | Tolerance owner |
|---|---|---|---|
| F1 Nairobi residential PV+battery | Baseline dispatch, SOC cycling | V1 engine run + hand energy balance | per-output (below) |
| F2 Commercial evening-peak site | Tariff-window dispatch, peak coverage | hand-calc + V1 | |
| F3 EV hub (day+evening sessions) | EV flexibility, charger limits | hand-calc | |
| F4 Weak-grid/outage scenario | Resilience, reserve enforcement | hand-calc | |
| F5 Off-grid site | No-grid boundary | hand-calc | |
| F6 Zero-battery system | Degenerate storage path | hand-calc | |
| F7 Zero-PV system | Degenerate PV path | hand-calc | |
| F8 Battery reserve boundary | Reserve floor precision | hand-calc | |
| F9 Inverter clipping | AC limit binding | pvlib benchmark | |
| F10 High-temperature derating | NOCT/temp model | pvlib benchmark | |
| F11 Export disabled | No-export constraint | hand-calc | |
| F12 Lagos commercial (NGN tariff) | Non-Kenyan currency/tariff | hand-calc | |

Tolerances are per output, defined with each fixture (proposed starting points, to be ratified in Phase 3): energy flows ±0.5% of daily total; SOC trajectory ±1 percentage point at each hour; conservation residual < 0.1% of throughput; NPV/LCOE ±1% vs. reference implementation; IRR ±0.05 percentage points; payback ±0.1 yr. pvlib comparisons get wider, documented bands (physics fidelity differs by design).

No single global tolerance may be used to claim parity.

## Parity closure — dispositions as of Phase 6 (2026-07-17)

Every row of the capability matrix, dispositioned. No row is unexplained.

| # | Capability | Disposition |
|---|---|---|
| 1 | Auth | **Replaced** — Neon Auth live (email/password + Google). Recovery/verification/session-management UI still open (tracked for pre-launch hardening) |
| 2 | Onboarding/site setup | **Ported** — org onboarding + site creation + Plan site step |
| 3 | Dashboard | **Ported (decision-focused)** — Overview with DB-backed counts; live energy view intentionally not reproduced |
| 4 | Simulation engines | **Ported with corrections** — v1.0.0 TS engine; F1–F12 verified; corrections in VALIDATION.md |
| 5 | Physics/KPI layer | **Ported selectively** — KPIs in dispatch/financial summaries |
| 6 | Sizing tools | **Partially ported** — system assumptions + clipping/ratio warnings; auto-sizing wizard and cable checks **Deferred** (contextual engineering checks milestone) |
| 7 | Financial suite | **Ported** — tested NPV/IRR/LCOE/payback/escalation/degradation, currency-agnostic |
| 8 | Tariffs | **Generalized** — ToU windows as data; user-entered; reviewed regional tariff profiles still **Deferred** (risk R4) |
| 9 | Locations dataset | **Superseded** — NASA POWER lookup replaces static tables; V1 Kenya/Africa tables not migrated (provenance-free) |
| 10 | NASA POWER | **Ported** — server-side, cached, live-verified |
| 11 | Forecasting (Python) | **Deferred** — ADR-0002; contracts stand |
| 12 | Optimization (Python) | **Deferred** — ADR-0002; parity suite is the acceptance gate |
| 13 | pvlib/SAM validation | **Deferred** — VALIDATION.md scopes what is/isn't claimed |
| 14 | Scenario save/load | **Ported + improved** — versioned append-only assumption sets |
| 15 | Run snapshots | **Ported + improved** — immutable runs with exact inputs (V1 stored summaries only) |
| 16 | Comparison | **Ported** — side-by-side from persisted runs; n-way deferred |
| 17 | Recommendation engine | **Partially ported** — warnings + binding-constraint style messages; full recommendation narrative **Deferred** to Python optimization milestone |
| 18 | Reports/exports | **Ported per ADR-0003** — print-ready report + JSON export from persisted runs; stored artifacts await object storage |
| 19 | Component catalogs | **Deferred** — schema fields exist (battery chemistry etc.); catalog UI with the sizing milestone |
| 20 | Component knowledge base | **Dropped for now** (content tool) |
| 21 | AI assistant | **Dropped for now** (product works without AI; revisit post-parity as explain-only) |
| 22 | Admin panel | **Superseded** — org roles + audit events; usage stats deferred |
| 23 | Audit log | **Ported** — audit_events on all privileged actions |
| 24 | User preferences | **Deferred** — no preferences exist yet to store |
| 25 | Pricing/subscriptions | **Dropped** (business decision pending) |
| 26 | Demo pages | **Dropped** — superseded by live preview + fixtures |
| 27 | Rate limiting/security utils | **Superseded** — DB-backed quotas live; edge auth limiting deferred (needs Redis/WAF) |
| 28 | i18n | **Deferred** — currency/units locale-aware via market data; full translation later |
| 29 | Signup workflow | **Superseded** — Neon Auth owns the flow; org onboarding replaces profile bootstrap |
