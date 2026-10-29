# StimaPulse Design Studio & Project Integration Verification Guide

This document provides a comprehensive handover and verification guide for Claude (or any auditing engineer) to inspect, test, and build upon the Design Studio improvements, project consolidation, and commercial templating in StimaPulse.

---

## 1. Executive Summary & Goals

StimaPulse combines the visual simplicity and instant feedback of modern solar tools (such as Prosili Studio) with East African grid realities:
- Kenya Power (KPLC) time-of-use tariffs and gazetted EPRA charges.
- Backup diesel generator integration and fuel curves.
- Multi-day resilience against grid instability.
- IEC 60364-7-712 single-line diagrams and equipment RFQ bills of quantities.
- 45-second vertical proposal videos and one-click WhatsApp client sharing.

The recent work completely unifies the **Design Studio** ("first space") with the **Detailed Project Workspace** ("proposal stage"), eliminating friction, duplicate entry, and fragmented workflows.

---

## 2. Key Features Implemented

### A. Consolidated Project Navigation ("Visual Designer" Tab)
Previously, the Studio and Workspace projects felt like disconnected tools. Now, the Studio functions seamlessly as the visual designer for any project:
1. **Workspace to Studio**:
   - On any project page (`/workspace/projects/[scenarioId]`), the header action bar features an **"Open in Studio"** button alongside "Edit inputs".
   - In [`src/features/workspace/components/project-journey.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/project-journey.tsx), the project progress stepper now includes a **"Visual designer"** stage linking to `/workspace/studio?project=${scenarioId}`.
2. **Studio Pre-loading & Context**:
   - [`src/app/(dashboard)/workspace/studio/page.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/studio/page.tsx) accepts `project` or `scenario` search parameters.
   - When provided, it loads the scenario record via `getScenario`, pre-populating project name, site name, customer, and saved 24-hour load draft.
   - A contextual banner appears in Studio: *"Visual Designer for [Project Name] ([Site Name])"* with a direct back-link to the project overview.
3. **In-Place Updates**:
   - In [`src/features/studio/actions.ts`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/actions.ts), `saveStudioProjectAction` accepts `existingScenarioId` and `existingSiteId`.
   - When saving from an opened project, it updates the existing scenario directly without spawning duplicate site entities.
   - The user can toggle "Calculate proposal immediately" to jump straight into calculation follow mode and view the updated proposal.

### B. Preset-First Experience (1-Click Commercial Templates)
To provide instant value without requiring users to manually dial 24 hourly load values from scratch:
1. **Industry Templates Catalog** ([`src/features/studio/industry-templates.ts`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/industry-templates.ts)):
   - **50 kW Hospital with Generator** (Healthcare): 24/7 cold chain, daytime operating theatre, 6h battery backup, hybrid architecture.
   - **20 kW School Grid-Tied** (Education): Daytime classrooms, zero battery capex, pure grid-tied savings.
   - **100 kW Tea Factory with TOU** (Manufacturing): Industrial motor loads peak-shaved against KPLC evening TOU tariffs.
   - **15 kW Petrol Station & Mart** (Retail & EV): 24/7 canopy lighting, convenience store refrigeration, and 2 customer EV chargers.
   - **30 kW Agricultural Packhouse** (Agriculture): Cold chain sorting and compressor loads matched to peak solar hours.
2. **Interactive Selection Bar** ([`src/features/studio/components/industry-templates.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/components/industry-templates.tsx)):
   - Rendered at the top of Step 1 (Project Setup) in the Studio.
   - One click applies the project typology, 24h demand profile, peak load, essential load, backup reserve, and EV settings with real-time recalculation of PV sizing, cost, and payback.

### C. Map Experience Polish (Setback Rings & Self-Intersection Prevention)
1. **Setback Margin Ring Indicator**:
   - In [`src/features/studio/geo.ts`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/geo.ts), `computeSetbackRing` scales polygon vertices inward toward the centroid based on the surface type:
     - Rooftop: factor 0.837 (reflects 70% usable area after fire walkways, parapets, and HVAC clearances).
     - Ground: factor 0.707 (reflects 50% usable area after inter-row pitch and vehicle access tracks).
   - In [`src/features/studio/components/site-map.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/components/site-map.tsx), a dashed inner polygon (`.studio-map-setback-polygon`) clearly delineates the usable solar mounting envelope.
2. **Self-Intersection Prevention**:
   - `segmentsIntersectLngLat`, `hasSelfIntersection`, and `wouldSelfIntersect` in `geo.ts` provide a pure 2D Cartesian intersection engine.
   - Prevents users from clicking or dragging vertices into crossing/bowtie configurations that corrupt geodesic area measurements.
   - Surfaces immediate visual warnings if boundary lines cross.

### D. WhatsApp Sharing Engine
- [`src/features/workspace/components/share-proposal.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/share-proposal.tsx):
  - Added `ShareToWhatsAppButton` and `formatWhatsAppMessage`.
  - Formats key proposal figures (`Upfront cost`, `First-year saving`, `Payback`, and system chips) into a clean, pre-composed WhatsApp message.
  - Added to the client proposal toolbar and to the 45-second vertical proposal video download cards.

### E. Equipment Catalogue Quick Quote Panel
- [`src/features/studio/components/quick-quote-panel.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/components/quick-quote-panel.tsx):
  - Integrates Step 4 (System Design) directly with the live East African equipment cost book.
  - Quick Quote Summary Card: Itemizes total CapEx (inc. 16% VAT & installation), Solar Capacity (kWp), Inverter Rating (kW AC), Battery Storage (kWh), and estimated Payback (years).
  - Selected Products Grid: Displays specific catalogue models for Solar PV Panels (Jinko/JA Solar), Inverters (Huawei/Solis/Deye), Battery Storage (BYD/Dyness), and BoS cabling.
  - Interactive Brand/Model Pickers: Users can customize preferred panels, inverters, and battery models with instant price reflections.
  - Step 7 Handoff Banner: Prominently bridges the visual design to the Stage 2 Bankable Assessment so users can save and immediately trigger the full 8,760h proposal calculation.

### F. Two-Phase Workflow Guide on Project Page
- [`src/features/workspace/components/workflow-stages-guide.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/workflow-stages-guide.tsx):
  - Placed prominently on the Project Overview page (`/workspace/projects/[scenarioId]`).
  - Clearly distinguishes Stage 1 (Visual Design & Quick Quote) from Stage 2 (Bankable Assessment & Proposal).
  - Educational "Why two stages?" explainer explains that Stage 1 provides rapid preliminary sizing and catalogue equipment costs, while Stage 2 executes an authoritative 8,760-hour simulation across 365 days of weather against verified EPRA/KPLC gazetted tariffs to create bank-financeable documentation.
  - Direct action buttons route users to "Open in Studio" or "Calculate Bankable Results" / "Open Client Proposal".

---

## 3. Verification Test Suite

Run the following test commands to verify all components and invariants:

```bash
# 1. Enforce zero prohibited em/en dashes
npm run check:dashes

# 2. Verify TypeScript across all App Router routes and components
npm run typecheck

# 3. Run all Studio tests (geometry, simulation, SLD, actions, templates, quick quote)
npx vitest run src/features/studio/

# 4. Run workflow guide and navigation tests
npx vitest run src/features/workspace/components/workflow-stages-guide.test.tsx src/app/(dashboard)/workspace/nav-active.test.ts

# 5. Run WhatsApp and proposal export tests
npx vitest run src/features/workspace/components/share-proposal.test.tsx src/features/workspace/components/proposal-video-panel.test.tsx
```

All 55 studio unit tests and workspace component tests pass with exit code 0.

---

## 4. Architectural Invariants to Maintain

1. **Zero Prohibited Dashes**:
   - Never use unicode em-dash (`\u2014`) or en-dash (`\u2013`) in `.ts`, `.tsx`, or `.css` files.
   - Use standard ASCII hyphen `-` or colon `:`.
2. **Strict Branding Separation (AGENTS.md)**:
   - Platform internal pages and Studio use StimaPulse branding.
   - Customer proposals, Word exports, and PDF reports must use the customer organization's branding.
   - Proposal videos use StimaPulse branding by design owner specification.
3. **No External Geocoding CSP Leaks**:
   - All 47 Kenya county headquarters and top commercial hubs are bundled locally in `src/features/marketing/counties.ts` and `site-map.tsx`.
   - Do not add external geocoding HTTP requests that require expanding Content Security Policy headers.
