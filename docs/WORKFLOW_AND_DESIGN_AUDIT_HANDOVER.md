# StimaPulse Design Workflow Updates & Claude Architecture Handover

**Date:** October 29, 2026  
**Repository:** [rauell1/StimaPulse](https://github.com/rauell1/StimaPulse)  
**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, PostgreSQL (Drizzle ORM)  
**Target Reviewer:** Claude / Lead Product & Systems Designer  

---

## 1. Executive Summary & Purpose

Today we executed a major overhaul across StimaPulse to streamline navigation, eliminate visual clutter, accelerate time-to-value for commercial solar developers, and provide a seamless bridge between **rapid visual design (Stage 1)** and **bankable institutional simulation (Stage 2)**.

This document records the exact architectural changes made, the files touched, and the design questions for Claude to evaluate and propose next-generation refinements.

---

## 2. Core Problem & Product Thesis

### The Commercial Solar EPC Challenge in East Africa
Solar engineering, procurement, and construction (EPC) firms in Kenya and greater East Africa encounter a persistent dilemma:
1. **Preliminary Sales Agility (Stage 1)**: When visiting a factory, hospital, or school, the sales engineer needs an instant rooftop layout, a credible 24-hour load curve, tier-1 distributor equipment pricing, and a simple payback figure in under 2 minutes. Heavy software (PVSyst, Helioscope) is too slow for preliminary site walks.
2. **Bankable Institutional Rigour (Stage 2)**: When seeking debt financing or presenting to a board of directors, ballpark numbers fail. The bank demands 8,760-hour chronological simulation, gazetted EPRA/KPLC time-of-use tariffs, diesel generator fuel consumption curves, backup reserve guarantees, and an IEC 60364-7-712 wiring single-line diagram (SLD).

### The StimaPulse Solution
StimaPulse unifies these two worlds into a continuous journey rather than siloed applications:
```
Landing Page / Command Palette
      │
      ▼
Workspace Home (Resume active project OR 1-click sample project)
      │
      ├───────────────────────┬──────────────────────┐
      ▼                       ▼                      ▼
Visual Design Studio     Quick Sizing        Full 8,760h Assessment
(Interactive Satellite   (1-Min Bill         (Hourly Interval
 Rooftop + 24h Curve)     Ballpark)           Simulation)
      │                       │                      │
      └───────────────────────┴──────────────────────┘
                              │
                              ▼
        Authoritative 8,760h Chronological Simulation
                              │
                              ▼
      Branded Proposal, Vector SLD, Tornado Chart,
           & 45-Second WhatsApp Video Pitch
```

---

## 3. Detailed Summary of Updates Made Today

### A. Privacy Consent Autohide & Workspace Layout Polishing
* **The Issue**: A persistent floating cookie button hovered over the bottom left corner across all pages, even after users had already confirmed their cookie preferences. Furthermore, the dark sidebar rail had a vertical scrollbar on standard laptop viewports, with a 100px light background gap beneath it.
* **Changes Made**:
  1. Updated [`src/features/privacy-consent/components/FloatingConsentTrigger.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/privacy-consent/components/FloatingConsentTrigger.tsx): Added an autohide condition (`if (!mounted || isBannerVisible || hasConsented) return null;`) so the floating cookie icon automatically disappears once choices are saved.
  2. Workspace specific suppression in [`src/app/(dashboard)/workspace/workspace.css`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/workspace.css): Added `.workspace-page .consent-trigger { display: none !important; }` to eliminate UI interference in CAD/workbench areas.
  3. Added manual `CookieSettingsLink` inside the user profile popover in [`src/app/(dashboard)/workspace/nav-links.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/nav-links.tsx) and the home footer, ensuring full GDPR/Kenya DPA 2019 compliance without visual obstruction.
  4. Fixed sidebar geometry: removed extraneous `padding-bottom: 100px`, added custom thin translucent scrollbars for overflowing screens, and anchored the account card with `margin-top: auto`.
  5. Added comprehensive test coverage in [`src/features/privacy-consent/components/FloatingConsentTrigger.test.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/privacy-consent/components/FloatingConsentTrigger.test.tsx).

### B. Marketing Landing Page Streamlining (`/`)
* **The Issue**: The landing page was excessively long and repetitive, displaying static mockup cards and redundant audience strips that slowed down understanding.
* **Changes Made** in [`src/app/(marketing)/page.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(marketing)/page.tsx):
  1. Streamlined the hero lede to deliver value immediately.
  2. Removed redundant audience strips and heavy static images from the 3 depth cards, replacing them with crisp typographic highlights.
  3. Condensed FAQ links into the top 3 commercial questions with direct links.
  4. Integrated the pricing teaser directly into the final call-to-action banner.
  5. Preserved all strict marketing test invariants verified by [`src/features/marketing/home-depths.test.ts`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/marketing/home-depths.test.ts).

### C. Workspace Home (`/workspace`) Decluttering & Fast-Starters
* **The Issue**: The workspace dashboard contained redundant 250px-tall cards underneath "New project site", pushing useful projects off-screen and offering no quick on-ramp for new signups or returning engineers.
* **Changes Made** in [`src/app/(dashboard)/workspace/page.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/page.tsx) & [`workspace.css`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/workspace.css):
  1. **1-Line Quick Resume Bar (`home-resume-bar`)**: Replaced bulky continue blocks with an elegant single-line status chip for returning users: shows the active project name, system capacity (e.g. `60 kWp Solar + 40 kWh Battery`), and last updated timestamp with a 1-click jump back to their active calculation.
  2. **Sample Project Loader (`home-sample-banner`)**: When `siteCount === 0`, first-time users see a welcoming on-ramp: *"Explore a Sample Commercial Project: Load a pre-configured 50 kW Nairobi Hospital (Solar + Battery + Generator hybrid)"* to inspect completed deliverables in under 30 seconds.
  3. **EPRA/KPLC Live Tariff Pulse (`market-pulse`)**: Added a gazetted tariff chip in the overview bar showing current commercial TOU rates (*KES 12.00 off-peak / 20.50 peak*), establishing immediate regulatory credibility.
  4. **Visual Studio Fast-Starter Tags (`home-launch-presets`)**: Added 4 direct preset tags on the Visual Studio card:
     - `[+ Hospital 50 kW]`
     - `[+ Tea Factory 100 kW]`
     - `[+ School 20 kW]`
     - `[+ Petrol Station 15 kW]`
  5. Supported `initialTemplateId` in [`src/features/studio/components/studio-workbench.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/components/studio-workbench.tsx) and [`src/app/(dashboard)/workspace/studio/page.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/studio/page.tsx) so clicking any preset automatically populates the 24h demand curve, backup targets, and sizing defaults on mount.

### D. Unified "New Project Site" Pathway Routing
* **The Issue**: Previously, creating a site via "New project site" hard-redirected to the 3-step assessment form (`/workspace/plan?site=id`), even if the user wanted to draw rooftop satellite polygons in Visual Studio or calculate a quick ballpark.
* **Changes Made**:
  1. Updated [`src/features/workspace/components/new-site-form.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/new-site-form.tsx):
     - Step 2 now displays a dedicated pathway selector:
       - **Visual Design Studio (Recommended)**: Satellite rooftop boundary drawing, 24h load curve, and instant quotes.
       - **Full 8,760h Assessment**: Hour-by-hour simulation against gazetted KPLC tariffs, generator curves, and bankable reports.
       - **Quick Sizing Ballpark**: 1-minute financial and payback ballpark from electricity bills without drawing.
     - Collapsible *Customize included systems* details retain complete control over Solar PV, Grid, EV Charging, and Water Pumping.
  2. Updated [`src/features/workspace/actions.ts`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/actions.ts) (`createSiteAction`):
     - Reads the `pathway` parameter and routes directly to `/workspace/studio?site=${siteId}`, `/workspace/quick-sizing?site=${siteId}`, or `/workspace/plan?site=${siteId}`.
  3. Studio Site Pre-loading & Deduplication:
     - In [`src/app/(dashboard)/workspace/studio/page.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/studio/page.tsx), `searchParams.site` looks up the created site and injects its name, customer, and ID into `StudioWorkbench`.
     - In [`src/features/studio/actions.ts`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/actions.ts) (`saveStudioProjectAction`), `existingSiteId` is reused when present rather than creating duplicate site records.
  4. In [`src/app/(dashboard)/workspace/quick-sizing/page.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/quick-sizing/page.tsx) and [`quick-sizing.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/quick-sizing.tsx), `initialProjectId` pre-selects the newly created site.

### E. Global Quick Jump Command Palette (`Ctrl + K` / `Cmd + K`)
* **The Issue**: As accounts grow to manage multiple sites and customer proposals, navigating through nested menus requires excessive clicking.
* **Changes Made**:
  1. Created [`src/features/workspace/components/quick-search.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/quick-search.tsx) (`WorkspaceQuickSearch`).
  2. Added the trigger button with shortcut indicator (`⌘K`) in the top navigation bar in [`src/app/(dashboard)/workspace/layout.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/layout.tsx).
  3. Integrated keyboard shortcuts (<kbd>Ctrl+K</kbd>, <kbd>Cmd+K</kbd>, <kbd>Esc</kbd>) and arrow key selection (<kbd>↑</kbd> / <kbd>↓</kbd> + <kbd>Enter</kbd>).
  4. Indexed 4 core categories:
     - **Design Tools**: Visual Design Studio, Quick Sizing Ballpark, Full 8,760h Assessment.
     - **Industry Presets**: 50 kW Hospital, 100 kW Tea Factory, 20 kW School, 15 kW Petrol Station & Mart.
     - **Specialized Calculators**: Microinverters Sizing, Solar Water Pumping (Boreholes).
     - **Management**: Projects & Scenarios, Customers Directory, Equipment Catalogue.
  5. SSR-safe implementation with unit tests in [`src/features/workspace/components/quick-search.test.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/quick-search.test.tsx).

---

## 4. Architecture Verification & Invariant Checklist

| Check | Tool / Standard | Result | Notes |
|---|---|---|---|
| **Zero Prohibited Dashes** | `npm run check:dashes` | Passed (0 violations) | No em-dashes (`\u2014`) or en-dashes (`\u2013`) in code or styles. |
| **TypeScript Compilation** | `npm run typecheck` | Passed (0 errors) | Strict Next.js App Router route types and component props validated. |
| **Vitest Full Test Suite** | `npm test` | Passed (1,528 passed) | All domain engine, studio simulation, and workspace tests pass. |
| **Branding Integrity** | `AGENTS.md` Rule | Verified | Internal tools show StimaPulse; customer proposals carry customer organization branding. |
| **Git Release** | Commit `5ae815a` | Pushed to `main` | Clean working tree on origin. |

---

## 5. Review & Feedback Request for Claude

Dear Claude, please inspect our current implementation and provide concrete architectural and UX recommendations on the following areas:

### Question 1: Visual Studio to Bankable Proposal Transition
* Currently, after drawing a roof in Studio and adjusting the 24h curve, the user can click **"Save as project"** (with *Calculate immediately* toggled on). This kicks off the 8,760h simulation in the background and redirects to the customer proposal view.
* *How can we make this handoff feel even more seamless and magical?* Should we offer an inline modal preview of the proposal directly within Studio, or is the instant redirect to the dedicated proposal page the cleaner model?

### Question 2: Equipment Catalogue Integration in Studio
* In Step 4 (Equipment Selection) of Studio, we size PV, inverters, and BESS batteries using tier-1 products from our database (e.g., Jinko 585W bifacial modules, Deye hybrid inverters, Felicity / BYD BESS).
* *How can we best expose equipment customization (e.g. swapping inverter models or battery chemistry) without cluttering the lightweight 7-step wizard?*

### Question 3: Mobile & Tablet Field Survey Responsiveness
* Sales engineers frequently visit remote sites with an iPad or Android tablet. While the leaflet satellite canvas supports touch gestures, drawing complex polygons can be fiddly on smaller touchscreens.
* *What mobile-first interaction patterns (e.g. tap-to-place pin, coordinate compass, GPS current location centering) would enhance the field survey experience?*

### Question 4: Client Proposal Closing Rates & Presentation Mode
* Once the proposal is generated, the engineer can download Word/PDF documents or share via WhatsApp.
* *What additional interactive presentation elements (e.g. interactive before/after electricity bill slider, carbon offset equivalent metrics, or local KES leasing comparison) would make the proposal irresistible to commercial boardrooms?*

---

## 6. Key Source Files for Review

- Visual Studio Workbench: [`src/features/studio/components/studio-workbench.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/components/studio-workbench.tsx)
- Studio Page Route: [`src/app/(dashboard)/workspace/studio/page.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/studio/page.tsx)
- Studio Server Actions: [`src/features/studio/actions.ts`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/studio/actions.ts)
- Site Creation Form: [`src/features/workspace/components/new-site-form.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/new-site-form.tsx)
- Workspace Server Actions: [`src/features/workspace/actions.ts`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/actions.ts)
- Command Palette: [`src/features/workspace/components/quick-search.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/features/workspace/components/quick-search.tsx)
- Workspace Dashboard: [`src/app/(dashboard)/workspace/page.tsx`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/page.tsx)
- Workspace Stylesheet: [`src/app/(dashboard)/workspace/workspace.css`](file:///c:/Users/royok/OneDrive/Documents/Coding/safaricharge-v2/src/app/(dashboard)/workspace/workspace.css)
