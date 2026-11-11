# Validation Statement — StimaPulse V2 Calculation Engine

Engine: `stimapulse-preview-ts` / `stimapulse-server-ts` v1.0.0 · input schema v1.0.0 · statement date 2026-07-17.

Status labels: **Verified** (by executable test in this repo) · **Externally checked** · **Deferred** (not yet validated — do not claim it).

## Verified by the automated suite (runs in CI via `npm test`)

| Property | Method | Evidence |
|---|---|---|
| Energy conservation | Per-hour AC-bus accounting; engine throws above 0.1% of daily throughput; residual reported in every result | `fixtures.test.ts` across F1–F12 |
| Determinism | Identical inputs ⇒ identical outputs (byte-equal, metadata timestamp excluded); no randomness anywhere in calculated values | per-fixture determinism tests |
| Single SOC state path | Each hour's reported SOC replayed from the previous hour's state and flows to 1e-6 kWh | `fixtures.test.ts` "threads battery state" |
| Periodic representative day | The day closes at the battery charge it opened with (opening charge solved by bisection), so no stored energy is counted as a free daily saving; hand-derived import totals for lossless and 81% round-trip cases | `fixtures.test.ts`, `audit-corrections.test.ts` |
| Whole-year money | Savings, NPV, payback and LCOE are priced from one periodic day per calendar month weighted by its day count; independent of the illustrated month and of its cloud factor; demand charges included; LCOE divided by useful solar energy | `audit-corrections.test.ts` |
| Scheduled outages | Battery holds the energy the next outage needs; only the essential load stays connected during an outage without a generator (hand-derived day and 8,760-hour checks) | `audit-corrections.test.ts`, `annual-engine.test.ts` |
| Reserve enforcement | SOC never below configured reserve, including outage and off-grid fixtures (F4, F5, F8 at 40%) | fixture assertions |
| Tariff-aware dispatch | Battery discharge is withheld in cheap hours when top-tier deficits remain (F2); peak hours receive discharge | fixture assertions |
| EV window honesty | Evening sessions charge in the evening (F3 ≥ 65 kWh after 18:00); unfittable energy surfaces as `ev-window-too-small` | fixture assertions |
| Inverter clipping | AC output capped at inverter rating; clipped energy reported and warned (F9) | fixture assertions |
| Temperature derating | 42 °C vs 24 °C output ratio bounded to a physical 85–98% band (F10) | fixture assertion |
| Degenerate systems | Zero-battery (F6: imports equal deficits exactly, 1e-9) and zero-PV (F7) paths exact | fixture assertions |
| Financial definitions | NPV vs hand calculation; IRR vs known 23.375% reference and 100% double-your-money case; daily↔annual coherence; baseline recomputed independently against tariff windows | `financial.test.ts` |
| No regional constants | Halving the NGN tariff exactly halves money outputs (F12); default tariff price is zero, never invented; CO₂ null without a sourced factor | fixture + draft tests |
| Cross-engine parity (TS↔TS) | Preview and authoritative server engines produce identical hours/dispatch/financial/warnings on all 12 fixtures | `parity.test.ts` |
| Tenant isolation | Two-organization read fencing proven against a live Neon branch | `isolation.integration.test.ts` (env-gated) |

## Externally checked

- **PVGIS 5.3 (EU JRC), 2026-11-11**: market sunshine profiles for all 12 markets with a profile now carry PVGIS PVcalc monthly panel-plane irradiation (SARAH3, ERA5 for Japan) for each reference city at the profile tilt facing the equator, with typical-year daytime temperatures. The previous approximate profiles were 4 to 12% low (Tanzania 4% high). For Nairobi (15 degrees, facing north), the engine's PV model with PVGIS's generic crystalline module and reflection loss gives 1,493 kWh/kWp/yr against PVGIS's 1,463.86 (+2.0%); with the catalogue's TOPCon panel it gives about 1,534. Evidence: `solar-validation.test.ts`, `solar-resource.test.ts`.
- **Kenya Power pass-through charges, 2026-11-11**: StimaTracker's /historic table (October 2026: FCC 3.22, FERFA 0.87, IA 0.48, WARMA 0.01 KES/kWh) matches People Daily's report of EPRA's October notice. VAT is applied to the energy charge, FCC and FERFA per Kenya Power's bill explanation. The live sync now reads the /historic page (`stimatracker-parser.test.ts`, `kplc-sync.test.ts`).

- **NASA POWER integration**: live climatology request for Nairobi (−1.2921, 36.8219) returned 5.82 kWh/m²/day annual — consistent with published East-African insolation; parser rejects NASA −999 fill values (unit-tested).
- **Engine throughput** (local benchmark, Node 24, 2 000 mixed-fixture runs after warmup): **0.083 ms/run (~12 000 runs/s)** — supporting ADR-0002's in-invocation execution model with ~5 orders of magnitude of headroom against the 300 s function cap.

## Python dispatch reference

The bounded linear-programming service under `services/optimization` treats 15, 30, and 60-minute power series explicitly. Six executable test fixtures verify power-to-energy conversion for each supported resolution (15, 30, and 60 minutes), tariff arbitrage, request hashing, dispatch evidence return, and validation rejection of unsupported resolutions, unsupported net-metering settlement, and invalid inputs. The request contract rejects monthly net metering because that settlement model is not implemented.

This is an independent optimization implementation, but it is not a pvlib or SAM solar-production comparison. It must not be used to mark the scientific-validation gate complete.

## Deferred — explicitly NOT yet validated

| Item | Why deferred | Planned gate |
|---|---|---|
| pvlib/SAM numeric comparison | Annual yield is now checked against PVGIS (above). A direct pvlib or SAM run on the same hourly weather is still not part of CI; the hosted solar service uses pvlib for saved runs when configured | Python validation harness milestone |
| Number-for-number V1 output parity | V1 runs persist only summaries, and V1 contains documented bugs the V2 engine deliberately corrects; agreed-difference records replace blind parity | validation harness milestone |
| Measured-data load profiles | Only template shapes exist; `basis` field reserves the contract slot | when demand-data upload lands |
| Sub-hourly resolution, multi-day/seasonal simulation | Representative-day model is a documented v1 simplification | authoritative Python engine milestone |
| Load/soak testing of deployed endpoints | No dedicated staging environment; local benchmark only covers the engine | deployment-hardening milestone (SCALABILITY.md scenarios) |

Any report generated by the product states the engine version, authority level, and these limitations; nothing above the "Deferred" line is claimed in user-facing material.
