# StimaPulse Studio: Prosili Benchmark & Claude Handover Brief

Last updated: 2026-10-27
Status: Studio Foundation Implemented (Types, SLD Generator, Load Profiler, Solar Climatology, 7-Stage Workbench, Route)

---

## 1. Executive Context & Objective

The user identified **Prosili Studio** (`https://prosili.com/studio`) as the exact design and UX vision intended for **StimaPulse**. 

StimaPulse is an institutional renewable energy planning and procurement platform tailored for East Africa (Kenya, Uganda, Tanzania). While StimaPulse has a powerful deterministic calculation domain, tariff model (KPLC / EPRA), and supplier RFQ procurement engine, its assessment UI previously leaned on form-based inputs. 

The goal of this initiative is to elevate StimaPulse into a high-tier, visual **Simulation Studio** that matches and exceeds Prosili's interactive CAD/GIS feel, while capitalizing on StimaPulse's unique advantages (EV fleet depots, commercial RFQs, and localized East African tariffs).

---

## 2. Screenshot Archive & Deconstruction of Prosili Studio

A full archive of 58 high-resolution screenshots from Prosili Studio has been saved and unpacked into the repository:
* Archive: `mockups/prosili/Screenshots.rar`
* Unpacked PNGs: `mockups/prosili/extracted/`

### Key Screens & UX Workflows Extracted:
1. **Dark Navy Studio Layout (`Screenshot 2026-10-27 190828.png`):**
   * Primary left navigation with 7 core stages:
     1. Project Setup
     2. Load Profile
     3. Solar Resource
     4. System Design
     5. Financial Model
     6. Simulation
     7. Results
   * Bottom bar with step indicator (`1 of 7`), back/next controls, and autosave indicators.
2. **Project Setup & GIS Canvas (`Screenshot 2026-10-27 192536.png`):**
   * Satellite view (Leaflet / Esri / Mapbox) with interactive polygon drawing tools (`Draw array area`, `Redraw ground area`, `Edit corners`).
   * Mount selector: `Ground-mounted | Rooftop | Ground and rooftop`.
   * Live calculated metadata: Coordinates, Nearest Road, Mapped Buildings, Install Area (m²).
3. **Load Profiling (`Screenshot 2026-10-27 190846.png` & `190909.png`):**
   * Sub-tabs: Community Templates, Facility Templates, Custom Builder, + Upload CSV.
   * Archetypes: Small Community (81 kWh/d), Medium Community (188 kWh/d), Commercial Hub (384 kWh/d), Agro-Processing (399 kWh/d).
   * 24-Hour hourly load curve area chart with Peak Demand (kW), Average Load (kW), Load Factor (%), and Annual Energy (kWh/yr).
   * Annual demand growth escalation model (%/yr).
4. **Solar Resource (`Screenshot 2026-10-27 190943.png`):**
   * NASA POWER satellite sync displaying Avg GHI (kWh/m²/day), Peak Sun Hours (hrs/day), Specific Yield (kWh/kWp/yr), and Avg Temperature (°C).
   * 12-month GHI histogram (Jan - Dec).
   * Manual design override inputs for measured GHI and temperature.
5. **System Design & Module Library (`Screenshot 2026-10-27 191239.png`, `191313.png`, `192550.png`):**
   * Searchable module library modal (Jinko, LONGi, Trina, etc.) with Voc, Vmp, Isc, bifaciality, and temperature coefficients.
   * String calculations: Modules per string, Coldest morning string Voc vs 1000V inverter limit, Hottest cell string Vmp vs MPPT operating window.
   * Battery storage (LiFePO4 rack, DoD %, C-rate, efficiency, lifetime cycles).
   * Diesel backup generator sizing with minimum load thresholds.
6. **Simulation Pre-Checks (`Screenshot 2026-10-27 193626.png`):**
   * Comprehensive green-check verification list before running 8,760-hour dispatch.
7. **Single-Line Diagram (SLD) Generator (`Screenshot 2026-10-27 194122.png` & `194134.png`):**
   * Vector schematic with high-contrast Main LV Busbar (400V 3P+N).
   * Hierarchical connections: PV Array -> Combiner -> DC Isolator -> PV Inverter -> Circuit Breaker -> Generation Meter -> Busbar.
   * Storage branch: Battery Rack -> BMS -> DC Fuse -> Bi-directional Inverter-Charger -> Circuit Breaker -> Busbar.
   * Grid branch: KPLC PCC -> Bi-directional Meter -> Main Grid Breaker -> Inverter/Busbar.
   * Protection: Type 2 Surge Protection Device (SPD), Neutral-Earth link, Earth Electrode (<= 5 ohm, TN-S).
   * Dynamic cable callouts: conductors, cross-section mm², insulation (H1Z2Z2-K, XLPE/SWA), and run lengths.
   * Integrated side drawer toggling between **Validation** (score gauge, sizing & cable alerts) and **Bill of Materials (BOM)** (itemized procurement schedule).

---

## 3. What Has Been Implemented in StimaPulse

The foundation for this Studio experience has been scaffolded, fully typed, verified, and integrated into the repository:

1. **`src/features/studio/types.ts`:**
   * Full data schemas for `StudioStep`, `MountType`, `LoadProfileArchetype`, `SolarResourceData`.
   * Complete SLD graph types: `SldComponentNode`, `SldConnection`, `SldValidationItem`, `SldBomItem`.
2. **`src/features/studio/components/single-line-diagram.tsx`:**
   * Declarative SVG Single-Line Diagram visualizer.
   * Renders standard IEC/IEEE electrical nodes, dark navy busbar, dynamic connection lines with cable spec tags.
   * Zoom controls, cable label toggle, interactive Validation drawer with 100-point engineering score, and Bill of Materials drawer.
3. **`src/features/studio/components/load-profile-editor.tsx`:**
   * 24-hour hourly load curve builder with community presets and StimaPulse's exclusive EV Charging Depot archetype.
   * Real-time metrics: Peak Demand kW, Average Load kW, Load Factor %, Annual MWh, and demand growth %/yr.
4. **`src/features/studio/components/solar-resource-card.tsx`:**
   * Climatology panel displaying satellite GHI metrics, 12-month histogram, and on-site pyranometer manual overrides.
5. **`src/features/studio/components/studio-workbench.tsx`:**
   * Master 7-stage Studio container coordinating Project Setup, Load Profile, Solar Resource, System Design, Financial Model, Simulation, and Results/SLD.
   * Sticky bottom HUD ticker displaying real-time PV capacity, battery storage, inverter rating, renewable fraction, and LCOE.
6. **`src/app/(dashboard)/workspace/studio/page.tsx`:**
   * Route established at `/workspace/studio` with organization auth checks and default site resolution.
7. **Verification Passed:**
   * `npm run check:dashes`: Zero em/en dashes.
   * `npm run typecheck`: 100% clean TypeScript build with Next.js route generation.

---

## 4. Where StimaPulse Beats Prosili (The Commercial Moat)

Prosili stops at technical design and a static PDF. StimaPulse can provide an end-to-end commercial closing platform:

1. **Integrated EV Charging & Fleet Electrification:** Prosili has no native support for EV charging depots, battery swap cabinets, or EV tariff structures. StimaPulse has native EV domain models.
2. **Direct Supplier Procurement (RFQ Portal):** In Prosili, users must manually find suppliers to price their BOM. StimaPulse already has a secure external supplier portal (`src/features/suppliers/`) that can turn the SLD BOM directly into a competitive RFQ package.
3. **Hyper-Local Regulatory & Tariff Data:** StimaPulse has verified EPRA KPLC gazetted commercial tariffs, monthly pass-through fuel adjustments, EPRA Nairobi pump prices, and all 47 Kenya county solar profiles.

---

## 5. Handover Roadmap for Claude

Here are the prioritized tasks for Claude to perfect and advance the Studio:

### Priority 1: Connect MapLibre GL / Leaflet + Turf.js to Project Setup Canvas
* Implement active polygon drawing on the `project-setup` step.
* As the user draws or resizes a rooftop or ground polygon, calculate area in m² using Turf.js and dynamically feed maximum allowable kWp into the System Design step.

### Priority 2: Wire Studio Inputs to StimaPulse's Deterministic Calculation Engine
* Connect the Studio state in `studio-workbench.tsx` to `@/domain/sizing` (`BuildableSystem`) and `@/domain/engine/dispatch.ts`.
* In Step 6 (`Simulation`), trigger the authoritative dispatch solver and feed the resulting sizing, cable runs, and BOM directly into the `SingleLineDiagram` component.

### Priority 3: Vector SLD Export to PDF & DXF
* Add direct client-side export of the SVG Single-Line Diagram into the PDF proposal/report via `pdf-lib` or `@napi-rs/canvas`.
* Optionally provide a DXF export option for electrical contractors using AutoCAD.

### Priority 4: Bridge SLD BOM to Supplier RFQ Exchange
* In Step 7 (Results/SLD), add a "Request Supplier Quotes (RFQ)" button that takes the itemized BOM and creates a procurement draft in `src/features/suppliers/`.
