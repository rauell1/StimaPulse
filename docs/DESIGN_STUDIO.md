# Design studio

`/workspace/studio` ("Design studio" in the workspace sidebar) lets a planner
draw a site on a map, describe how power is used, and get a suggested solar,
battery and inverter system with savings, a design grade, a sensitivity
tornado, a single-line wiring diagram and a one-click supplier quote request.

It was built against the "StimaPulse Studio" handover brief, benchmarked on
two Prosili mini-grid reports and one Prosili SLD export. The brief also
described Studio files, 58 Prosili screenshots and a handover document as
already in the repository; none of them existed on any branch, so everything
here was built from scratch on top of the existing sizing and dispatch
domain (rauell1/StimaPulse#311).

## What exists

| Area | Where | Notes |
| --- | --- | --- |
| Seven plain steps: Your site, Power use, Sunshine, Your system, Prices, Results, Drawing and quotes | `src/features/studio/components/studio-workbench.tsx`, `src/features/studio/types.ts` | Each step opens with one plain sentence; engineering detail sits under "details" (docs/VISUAL_GUIDE.md standard). |
| Site map and area to capacity | `src/features/studio/geo.ts`, `components/site-map.tsx` | Dependency-free Web Mercator tiles (Esri imagery, OpenStreetMap streets). Spherical area matches `@turf/area`. |
| Area cap in sizing | `SizingRequest.siteMaxPvKwp`, `PlanDraft.siteMaxPvKwp` | Optional; absent means no change to sizing. |
| Load builder with presets, growth and EV charging | `components/load-profile-editor.tsx`, `load-presets.ts` | Six presets including an EV depot and boda swap preset. |
| Sunshine | `components/solar-resource-card.tsx` | Kenya market climatology, NASA POWER lookup for the drawn site, manual monthly override. |
| Simulation | `simulation.ts` | Reuses `draftToPreviewInputs`, `runPreview`, `annualizePreviewInputs` and `runAnnualSimulation`; no forked rules. |
| Plain verdict and summaries | `src/domain/plain-language.ts` | Same sentences in the Studio and the proposal. |
| Design grade (six sub-scores, A to F) | `src/domain/design-assessment.ts` | Linear scales stated next to every score. |
| Sensitivity tornado | `src/domain/sensitivity.ts`, `components/sensitivity-tornado.tsx` | One input at a time; NPV, payback and cost per solar kWh. |
| Single-line diagram | `sld.ts`, `sld-export.ts`, `components/single-line-diagram.tsx` | One layout for screen, SVG, vector PDF, proposal PDF and Word. |
| Supplier quote request from the equipment list | `bom-rfq.ts`, `src/features/suppliers/studio-tender.ts`, `components/tender-panel.tsx` | Creates a draft RFQ on an existing project; prices are never sent. |
| Saved runs and proposals | `src/features/workspace/run-engineering-review.ts`, `src/lib/reports/engineering-review-sections.ts`, `word-document.ts`, `figures.ts` | Authoritative runs save the grade and sensitivity; PDF and Word show them with the SLD and tornado. |

## Not done yet

Everything below is known and deliberately out of the first release. Each
item says what is missing, why it matters, and where the work would go.

### 1. Verification and release

1. **CI has never run on this code.** Since at least 20 October 2026 every
   GitHub Actions job in the repository (on `main` too) fails within two
   seconds with no runner assigned and no steps executed, which points to an
   account-level billing, spending-limit or Actions setting. Lint,
   typecheck and the 1,461 unit tests pass locally, but `verify`,
   `dependency-audit`, `browser-smoke`, `authenticated-browser`,
   `security-integration` and `python-optimization` have not executed. An
   owner must fix Settings, Billing / Actions, then re-run CI on `main` and
   fix anything it finds.
2. **No end-to-end test for the Studio.** There is no Playwright spec under
   `e2e/` that signs in, draws a site, calculates and downloads the PDF. The
   flow was checked by hand through a temporary unauthenticated harness that
   was not committed. Add `e2e/design-studio.spec.ts` covering the seven
   steps, the PDF and SVG downloads and the quote request (against the E2E
   database).
3. **Satellite imagery was never seen loading.** The build sandbox blocks the
   tile hosts, so only the empty map, the outline and the area maths were
   verified. Check the Vercel preview on a real network: tiles load, the CSP
   allows them (`img-src` in `src/lib/security/csp.ts`), and nothing is
   blocked by the proxy.
4. **No real-data check with an engineer.** The SLD ratings, cable labels and
   design grade have not been reviewed by a licensed electrical engineer or
   compared side by side with a real Prosili export for the same site.
5. **Phone and dark mode not checked.** Layouts were checked at desktop widths
   only. The map, the 24 bar load editor and the SLD sheet need a pass at
   320 to 414 px and in dark mode (the SLD is always drawn on white paper by
   design).
6. **No formal accessibility audit.** The map has keyboard panning, zoom and
   point entry, and every chart has a text label, but there has been no WCAG
   2.1 AA audit (focus order through the steps, screen reader reading of the
   tornado, contrast of map overlays on imagery).

### 2. Site map

1. **No address or place search.** You can jump to seven Kenyan towns or type
   coordinates. There is no geocoder. The 47 county headquarters already in
   `src/features/marketing/counties.ts` could replace the seven towns
   immediately; a geocoder needs a provider decision, a key and a CSP
   `connect-src` entry.
2. **Tile provider licensing.** Esri World Imagery terms need confirming for
   commercial use, and the OpenStreetMap tile servers do not allow heavy
   production traffic. Choose a keyed provider (Mapbox, MapTiler, Esri with a
   licence) and change `BASEMAPS` in `site-map.tsx` and `img-src` in
   `csp.ts`.
3. **One outline only, no keep-out zones.** You cannot draw several roof
   planes or cut out water tanks, skylights, plant or shaded areas.
4. **Setbacks are a flat percentage.** Usable area is 70% of a roof or 50% of
   ground, not a geometric inward buffer from the edges (Prosili uses a 3 m
   boundary setback). Add a polygon inset in `geo.ts`.
5. **No panel layout, tilt, orientation, row pitch or shading.** Prosili
   reports tables, rows, row pitch for no shading between 09:00 and 15:00 at
   the winter solstice, ground cover ratio and "modules that do not fit".
   The Studio has none of this; panels per area use a 22.5% module
   efficiency because the catalog has no module dimensions. Needs module
   length and width in `src/domain/sizing/catalog.ts`, a layout routine and a
   per-plane azimuth and tilt.
6. **No self-intersection check.** A crossed outline gives a wrong area.
   Reject or untangle it in `geo.ts` before computing capacity.
7. **The outline is not saved to a project.** It lives only in the user's
   browser (localStorage key `stimapulse.studio.v1`), so it is lost on another
   device and invisible to teammates.

### 3. Data and calculation

1. **Studio results are not saved.** The Studio calculates in the browser with
   the preview engine. There is no "Save as project" that creates a site,
   scenario and authoritative run, so a Studio design cannot be versioned,
   compared, shared or turned into the standard proposal directly. This is
   the largest functional gap; wire the Studio draft into the existing plan
   and run actions (`src/features/workspace/run-actions.ts`).
2. **Kenya only.** The page loads the KE catalog and KES cost book and the
   copy assumes Kenya. Other markets need a market selector, their cost
   books and translated tariff wording.
3. **County solar profiles are not used.** The brief lists all 47 Kenya
   county solar profiles; the Studio uses one national climatology unless the
   user fetches NASA POWER for the drawn site. Default the sunshine step to
   the nearest county from `counties.ts`.
4. **EPRA tariffs are not selectable.** Prices start from the organization's
   approved KE rate and are typed in. The reviewed EPRA/KPLC tariff profiles
   in `src/domain/tariffs.ts` (`APPROVED_REGIONAL_TARIFFS`) are not offered
   as a picker, and their time-of-use windows and surcharges are not applied
   automatically.
5. **EPRA fuel prices are not used.** The diesel price is typed in; the EPRA
   pump price schedule (`src/domain/fuel-prices.ts`) is not wired in.
6. **Settings the engine supports but the Studio does not expose:** generator
   size (fixed at the plan default), demand charges, export caps, grid outage
   hours, exact equipment model selection and installed-equipment quantities,
   battery replacement year and cost, debt financing, and maintenance
   escalation.
7. **Demand growth is one design-year scale.** The load curve is multiplied
   once by the growth over the chosen horizon; the financial model does not
   grow demand year by year.
8. **The annual run uses representative days.** Each month is one typical day
   repeated, not measured hourly weather. Saved authoritative runs can use the
   hourly solar science service (`requestSolarScience`); the Studio does not.
9. **The EV model is two sessions a day.** Daytime and evening charging are
   each one session limited to one charger's power, so large fleets with many
   simultaneous chargers are underestimated. A per-vehicle or per-charger
   session list would fix it.

### 4. Design grade and sensitivity

1. **Scales are StimaPulse's own and need product sign-off.** Prosili's exact
   formulas are not public. The six linear scales in `design-assessment.ts`
   (for example 300 cycles a year for full battery utilization, 70% mean
   loading for generator efficiency) and the verdict thresholds in
   `plain-language.ts` (payback of 7 years or less with positive NPV is a
   "strong investment") are judgments to confirm.
2. **One input at a time only.** No combined scenarios (for example high
   tariff and high battery price together), no Monte Carlo, and no
   break-even values ("the electricity price at which NPV is zero").
3. **Cost per solar kWh is not a full cost of supply.** The tornado's LCOE
   option is the engine's PV LCOE, so tariff and diesel changes do not move
   it. A system-level cost of supply (Prosili's LCOE including grid and
   diesel) is not modelled.
4. **No load and generation duration curves or lowest-solar-week chart.**
   Prosili's report has these; the Studio shows monthly energy and one typical
   day.
5. **No component statistics tables.** Prosili lists per-component hours of
   operation, capacity factor, losses, starts and fuel use. Only a subset is
   in "Energy and technical details".

### 5. Single-line diagram

1. **Ratings are indicative.** Protective devices are 1.25 times design
   current rounded up to the next standard frame; poles follow the supply
   phase; cable constructions are generic (H1Z2Z2-K for DC, XLPE/SWA for AC).
   No discrimination study, fault-level check, earthing calculation or
   standards reference (for example IEC 60364-7-712 for PV installations). The drawing says "Not for
   construction without engineer approval".
2. **Simplified topology.** Several inverters show as "N x inverter" with one
   string set; there is no per-MPPT string allocation, no separate PV and
   battery inverters (Prosili draws AC-coupled PV inverters separately), no
   ATS wiring detail, no MV connection or transformer, and no distribution
   feeder or customer connections for mini-grids.
3. **No CAD export.** SVG and PDF only; no DXF or DWG for electrical
   contractors.
4. **Not editable.** The diagram is generated; a user cannot move or relabel a
   symbol.
5. **Web proposal view.** The HTML proposal (`ProposalDocument`) shows the
   tables and plain summaries but not the SLD or tornado drawings; PDF and
   Word do.

### 6. Supplier quotes

1. **Invitations are still a second step.** The Studio saves a draft request;
   suppliers are invited from Quotes and costs, Procurement. There is no
   supplier directory or "verified East African distributors" picker in the
   Studio, and no closing date is set.
2. **Needs an existing project.** A request must be attached to a project
   option; with no projects the panel links to Projects instead.
3. **Pro only.** It follows the existing `procurement.manage` permission and
   plan gate.
4. **Generic lines for balance of system.** Mounting, protection and cabling
   lines carry a scope description rather than full technical
   specifications.

### 7. Documentation and product copy

1. **No user help article.** The workspace help guide
   (`src/features/help/workspace-help-guide.tsx`) and the assistant knowledge
   do not mention the Design studio.
2. **Marketing and AI crawler content not updated.** `llms-full.txt` and the
   marketing pages do not describe the Studio.
3. **Prosili screenshots never received.** Only two PDF reports and one SLD
   image were available as benchmarks; the 58-screenshot archive
   (`mockups/prosili/`) was not in the repository, so the screen-by-screen
   comparison in the brief was not possible.
