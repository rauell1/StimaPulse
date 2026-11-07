# Design studio

`/workspace/studio` ("Design studio" in the workspace sidebar) lets a planner
draw a site on a map, describe how power is used, and get a suggested solar,
battery and inverter system with savings, a design grade, a sensitivity
tornado, a single-line wiring diagram and a one-click supplier quote request.

It was built against the "StimaPulse Studio" handover brief, benchmarked on
two Prosili mini-grid reports and one Prosili SLD export, on top of the
existing sizing and dispatch domain (rauell1/StimaPulse#311). The follow-up
round matched the 58 Prosili screenshots in `mockups/prosili/extracted/` and
`docs/PROSILI_BENCHMARK_AND_CLAUDE_HANDOVER.md`: saving to a project,
county-smart sunshine, a calmer stepper and a phone layout.

## What exists

| Area | Where | Notes |
| --- | --- | --- |
| Seven plain steps: Your site, Power use, Sunshine, Your system, Prices, Results, Drawing and quotes | `src/features/studio/components/studio-workbench.tsx`, `src/features/studio/types.ts` | Each step opens with one plain sentence; engineering detail sits under "details" (docs/VISUAL_GUIDE.md standard). |
| Sizing sheet (one-page live workbook view) | `src/features/studio/use-studio-design.ts`, `components/sizing-sheet.tsx`, `components/sheet/`, `sheet-helpers.ts` | **Steps \| Sheet** toggle at the top of the Studio (`?layout=sheet` and localStorage). Shows Panels A to E and a sticky Live Result column on one page, debounces the 8,760-hour simulation as you type, and supports manual overrides with "Back to automatic" and editable quotation extras. |
| Site map and area to capacity | `src/features/studio/geo.ts`, `components/site-map.tsx` | Dependency-free Web Mercator tiles (Esri imagery, OpenStreetMap streets). Spherical area matches `@turf/area`. |
| Area cap in sizing | `SizingRequest.siteMaxPvKwp`, `PlanDraft.siteMaxPvKwp` | Optional; absent means no change to sizing. |
| Load builder with presets, growth and EV charging | `components/load-profile-editor.tsx`, `load-presets.ts` | Six presets including an EV depot and boda swap preset. |
| Sunshine | `components/solar-resource-card.tsx`, `county-sunshine.ts` | Loads the NASA POWER record for the site's county town on its own (chosen county, else the county nearest the drawn outline); the exact site's record and typed monthly values always win. Falls back to the Kenya average and says so if the lookup fails. Four summary cards. |
| Save as project | `actions.ts`, `components/save-project-button.tsx` | One click creates a project (site) and its first assessment through `saveScenarioAction`, so the stored result is computed on the server; opens the project page, where the final calculation and the proposal are. Removes the project again if the assessment cannot be saved. |
| Immersive layout | `studio-workbench.tsx`, `studio.css`, `src/app/(dashboard)/workspace/nav-links.tsx` | The Studio's seven steps replace the workspace rail (brand, organization, ticked steps, Projects, Exit studio); one sticky bottom bar holds progress, the live summary and Back / Next. The workspace itself uses the same dark rail, with "New design" as the way to start. |
| Customers and starting over | `studio/page.tsx`, `actions.ts`, `studio-workbench.tsx` | `?customer=<id>` (from a customer's page) files the saved project under that customer, checked against the organization on the server. "Start over" in the rail clears the design saved on this device. |
| Required fields per step | `step-requirements.ts`, `studio-workbench.tsx` | Next stays closed until the step's essentials are in: project name and county; daily use; a loaded sunshine record or the Kenya average confirmed on purpose; a buildable system; the prices the system uses (electricity, diesel, export); calculated results. The bottom bar lists what is missing; later steps in the rail stay locked. |
| What next (Studio to full assessment) | `save-project-button.tsx`, `actions.ts`, `scenario-actions.ts` | The last step offers "Make the client proposal" or "Continue in the full assessment". The second saves the design and opens `/workspace/projects/<id>/assessment` with every Studio answer already filled in (`continueTo: "assessment"`). |
| Calm stepper | `studio-workbench.tsx`, `prerun-checks.ts`, `components/results-visuals.tsx`, `components/kpi.tsx` | Progress dots with "N of 7", "Saved on this device", Back and Next; summary cards on Power use; a pre-run checklist with a way back to each step; a half-circle score gauge. |
| Phone layout | `studio.css` | Checked at 320, 390, 768 and 1280 px: nothing sticks out of the screen. On phones the summary bar shows solar, battery and cost; presets and cards go two to a row; the tornado puts names above the bars; the wiring diagram pans sideways with a hint. |
| End-to-end test | `e2e/design-studio.spec.ts` | Signed-in walk through all seven steps on desktop and phone: county, outline, EV preset, sunshine, system, prices, results with gauge and tornado, SLD with SVG and PDF downloads, and an overflow check on every step. Runs with the existing E2E auth state; skipped without it. |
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

**Sizing sheet (one-page, live, overridable view of the same design):** implemented in `src/features/studio/components/sizing-sheet.tsx` per [`docs/handover/ARGON_SIZING_SHEET.md`](handover/ARGON_SIZING_SHEET.md).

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
2. **End-to-end test not yet run signed in.** `e2e/design-studio.spec.ts`
   passed against a temporary unauthenticated harness (desktop and Pixel 7),
   but not against the E2E database with real auth, because CI cannot run
   (item 1). It does not click "Save as project" or send a quote request,
   because both write shared data; add those once the E2E database is reset
   per run.
3. **Satellite imagery was never seen loading.** The build sandbox blocks the
   tile hosts, so only the empty map, the outline and the area maths were
   verified. Check the Vercel preview on a real network: tiles load, the CSP
   allows them (`img-src` in `src/lib/security/csp.ts`), and nothing is
   blocked by the proxy.
4. **No real-data check with an engineer.** The SLD ratings, cable labels and
   design grade have not been reviewed by a licensed electrical engineer or
   compared side by side with a real Prosili export for the same site.
5. **Dark mode not checked.** Phone widths from 320 px up are covered
   (see "Phone layout" above). Dark mode has not been checked (the SLD is
   always drawn on white paper by design). On phones the load chart's hour
   labels are small, and the fixed summary bar can sit over the lower part of
   the map until the page is scrolled.
6. **No formal accessibility audit.** The map has keyboard panning, zoom and
   point entry, and every chart has a text label, but there has been no WCAG
   2.1 AA audit (focus order through the steps, screen reader reading of the
   tornado, contrast of map overlays on imagery).

### 2. Site map

1. **No address or place search.** You can choose one of the 47 counties
   (the map moves to its headquarters town) or type coordinates. There is no
   geocoder; that needs a provider decision, a key and a CSP `connect-src`
   entry.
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
7. **The outline is not saved to a project.** "Save as project" stores the
   design (sizing, load, sunshine, prices and the area cap), but not the
   outline itself, which lives only in the user's browser (localStorage key
   `stimapulse.studio.v1`). Sites have no geometry column yet.

### 3. Data and calculation

1. **Saving makes a new project every time.** "Save as project" always
   creates a new project; it cannot add a second option to an existing
   project or update one saved earlier. The final (authoritative) calculation
   is still one click on the project page, because it needs the tariff
   evidence reviewed there; the Studio does not start it.
2. **Kenya only.** The page loads the KE catalog and KES cost book and the
   copy assumes Kenya. Other markets need a market selector, their cost
   books and translated tariff wording.
3. **County sunshine is one point per county.** The county record is the
   NASA POWER record for the county headquarters town, fetched live (cached
   per point). Large counties such as Turkana or Marsabit vary more than one
   point shows; draw the site and use its own record there.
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
3. **Prosili screenshots received.** The 58-screenshot archive and extracted
   images are now committed in the repository under `mockups/prosili/extracted/`
   (and `mockups/prosili/Screenshots.rar`) for screen-by-screen benchmarking and
   feature matching.
