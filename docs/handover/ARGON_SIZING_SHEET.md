# Handover for Argon: the Sizing sheet view

Audience: Argon (Antigravity), picking this up after Claude Code.
Owner of the product: the StimaPulse founder. Repository: `rauell1/StimaPulse`.
Status: not started. Everything it builds on is merged with
rauell1/StimaPulse#324.

Read this whole file before writing code. Then read `AGENTS.md` and
`docs/DESIGN_STUDIO.md`.

---

## 1. Why this exists

The founder sizes systems in an Excel workbook
(`solar_sizing_calculator_Final.xlsx`, not in the repo). It feels easier than
the website for four reasons:

1. **One sheet.** Every input, every check and the result are on one screen.
2. **Instant.** Change a cell and everything updates. There is no Calculate button.
3. **Overridable.** Any automatic number (inverter units, battery modules,
   panels per string, a BOM quantity) can be typed over.
4. **The quote sits beside the sizing** and updates with it.

The website already calculates *better* than the workbook: an hour-by-hour
year (8,760 hours), county sunshine, time-of-use tariffs, NPV, IRR and LCOE
from one model, a design grade and a sensitivity tornado. What it lacks is
the *feel* of the workbook. The Design studio walks through seven steps, and
results wait for "Calculate".

**Goal:** add a second view of the same Studio design, called the **Sizing
sheet**. It shows everything on one page, recalculates as you type, and lets
you override any automatic number. It is not a second calculator. It reads
and writes the same `PlanDraft` and calls the same functions as the Studio
steps.

---

## 2. Rules you must follow (non-negotiable)

1. **This is not the Next.js you know.** Before writing any route or
   component code, read the relevant guide in `node_modules/next/dist/docs/`
   (see `AGENTS.md`). Next 16, React 19, Tailwind v4.
2. **Never fork a calculation rule.** Sizing, costs, dispatch and finance come
   only from the existing functions in section 5. If a number on the sheet
   cannot be produced by them, extend the domain function and add a test.
   Never recompute it inside a component.
3. **No em dashes or en dashes** in `.ts`, `.tsx` or `.css` files. Use commas,
   colons or plain hyphens. CI and reviewers check this.
4. **Plain words.** Labels read like the Studio's: "How much power the site
   uses in a day", not "Daily load (kWh/d)". Units go after the value, and
   engineering terms sit in a "details" disclosure.
5. **Branding (`AGENTS.md`).** Use StimaPulse branding and the S pulse logo
   from `@/features/brand/logo`. Customer names are content, never branding.
6. **One way to start a design.** Do not add a new menu entry or a new page
   to the workspace rail. The sheet is a view *inside* the Studio (section 4).
7. **Tests with every change.** Use Vitest for domain and pure helpers, and
   Playwright for the view (`e2e/design-studio.spec.ts` is the pattern).
8. **Git.** Work on a feature branch, open a PR into `main`, and keep CI green.
   Never force-push, rewrite history, or skip or disable a test.

---

## 3. What "done" looks like (acceptance criteria)

A planner opens the Studio, switches to **Sheet**, and can:

- [ ] See every input group and the live result on one page at 1280 px wide.
      Nothing important needs a step change.
- [ ] Change any input and see sizes, cost, savings, payback, NPV and the
      checks update within about half a second, with no Calculate button.
      Typing stays smooth.
- [ ] See each automatic number (inverter model and units, panel count, panels
      per string, battery modules and banks) with an **Override** control.
      Overridden values are marked, and "Back to automatic" clears them.
- [ ] Edit quotation quantities and add extra line items, and watch the total,
      VAT and cost per kWp update.
- [ ] Switch back to **Steps** and find every value as it was, in both
      directions. Both views share one draft.
- [ ] Save the project with the existing Save button. The saved project
      recalculates on the server exactly as today.
- [ ] Use it on a phone. The layout collapses to one column (inputs, then
      results) with no horizontal scroll at 320, 390 and 768 px.
- [ ] Run `npx tsc --noEmit`, `npx eslint src --quiet`, `npx vitest run` and
      the Studio e2e spec with no failures.

---

## 4. Design

### 4.1 Where it lives

- Route: unchanged, `/workspace/studio`. Add a view switch at the top of the
  Studio stage: **Steps | Sheet**. Keep the choice in the URL
  (`?layout=sheet`) and in a new `layout: "steps" | "sheet"` field of the
  Studio's localStorage save (`Saved` in `studio-workbench.tsx`), so a reload
  keeps it. Do not reuse the existing `view` field: it holds the map's
  centre and zoom.
- Component: `src/features/studio/components/sizing-sheet.tsx`, plus small
  panels in `src/features/studio/components/sheet/`.
- Styles: `src/features/studio/studio.css`, prefixed `.studio-sheet-`. Use the
  existing tokens (`--line`, `--surface`, `--soft`, `--moss`, `--text-sm`,
  `--radius-md` and the rest). Do not add raw colours.

### 4.2 Layout (desktop)

```
+------------------------------------------------------------+------------------------+
| A  Site and power use            | B  Sunshine             |  LIVE RESULT (sticky)  |
|    county, daily kWh, peak kW,   |    county record or     |  Solar kWp  Battery kWh|
|    essential kW, backup hours    |    monthly values       |  Cost  Saving/yr       |
+----------------------------------+-------------------------+  Payback  NPV  IRR     |
| C  System (automatic + override)                           |  Design grade          |
|    inverter model x units [Override]  panels x W [Override]|  Checks (fail/warn)    |
|    panels per string [Override]  battery modules/banks     |  Loan check            |
+------------------------------------------------------------+                        |
| D  Prices and money                                        |  [Save]  [Steps view]  |
|    KPLC schedule, all-in toggle and breakdown, peak hours, |                        |
|    escalation, discount rate, years, loan share/rate/term  |                        |
+------------------------------------------------------------+                        |
| E  Quotation (editable)                                    |                        |
|    BOM lines with qty, rate, total; extras; VAT; per kWp   |                        |
+------------------------------------------------------------+------------------------+
```

Panels are plain bordered sections (no drop-downs or accordions) with a
heading letter, A to E, echoing the workbook's sections. The result column is
sticky on desktop and moves to the top as a compact bar on phones. Reuse
`HudItem`/`Kpi` from `components/kpi.tsx`.

### 4.3 Live recalculation

Measured on the default design: sizing (`resolveAutomaticDraft`) takes about
**0.4 ms**, and the full year (`runStudioSimulation`) about **68 ms**.

- Sizing and cost: recompute on every change. It is already a `useMemo` in
  `studio-workbench.tsx` (`live`).
- Full simulation: debounce about 300 ms after the last edit, then run it.
  Keep the previous result visible and dimmed (`aria-busy`) while it runs.
  Never block typing. If it needs more than 150 ms on slow phones, move it to
  a Web Worker. The functions are pure, so they move cleanly.
- The Studio's "stale result" logic (`runKey`, `stale`) must not show a
  "Calculate again" prompt in sheet view. The sheet is always current.
- Loan fields are already excluded from `runKey` on purpose. Keep it that
  way: the loan check reads the draft directly.

### 4.4 Overrides (the Excel "manual override cell")

The draft already supports them. Do not invent new fields:

| Sheet control | `PlanDraft` field | Automatic when |
|---|---|---|
| Inverter model | `selectedInverterId` | `null` |
| Inverter units | `installedInverterUnits` | `undefined` |
| Panel model | `selectedPanelId` | `null` |
| Panel count | `installedPanelCount` | `undefined` |
| Panels per string | `installedPanelsPerString` | `undefined` |
| Battery model | `selectedBatteryId` | `null` |
| Battery banks / modules per bank | `installedBatteryBanks`, `installedBatteryModulesPerBank` (set both or neither) | `undefined` |
| Extra quote lines | `quotationExtras` | empty |
| Fixed total cost | `autoCost=false` + `capexMajor`, `omPerYearMajor` | `autoCost=true` |

The sizing engine validates these and throws a plain message on a bad
combination, for example "Enter both battery banks and modules per bank.".
Show that message next to the control. Never swallow it.
`src/features/workspace/components/equipment-selection.tsx` already edits
some of these fields in the full assessment; reuse its logic rather than
copying it.

### 4.5 Quotation panel

The data is `sizing.bom.lineItems` (category, description, specification,
quantity, unit, unitPrice, total, source, confidence) and `sizing.cost`.

- Equipment quantities are edited through the overrides above, so the rules
  stay in one place.
- Balance-of-system lots are shown read-only, with their specification text.
  Small sites already show "Scaled to N% of the 20 kW system allowance"
  (`FIXED_LOT_REFERENCE_AC_KW`, `FIXED_LOT_MIN_SCALE` in
  `src/domain/sizing/index.ts`).
- Extra lines are added and edited through `quotationExtras` (the sizing
  request validates up to 30 unique items).
- Show the subtotal, VAT, total and cost per kWp, all from `sizing.cost`.

---

## 5. Code map (what to reuse)

| Need | Use | File |
|---|---|---|
| The Studio draft and state | `StudioWorkbench` state: `draft`, `site`, `load`, `ev`, `patchDraft`, `live`, `run` | `src/features/studio/components/studio-workbench.tsx` |
| Fold the site and load into a draft | `studioDraft(evDraft, site, load, catalog)` | `src/features/studio/simulation.ts` |
| Sizing and cost (instant) | `resolveAutomaticDraft(draft, catalog)` returns `{ sizing }` | `src/features/workspace/plan-draft.ts` |
| Full year and finance | `runStudioSimulation(draft, catalog, capacity)` | `src/features/studio/simulation.ts` |
| Checks before results | `prerunChecks`, `readyToRun` | `src/features/studio/prerun-checks.ts` |
| Required fields | `stepRequirements`, `missingRequirements` | `src/features/studio/step-requirements.ts` |
| Plain verdict sentences | `investmentVerdict`, `assessmentSummary`, `sensitivitySummary` | `src/domain/plain-language.ts` |
| KPLC price breakdown | `TariffBreakdown` component, `allInRateBreakdown()` | `components/finance-checks.tsx`, `src/domain/tariffs.ts` |
| Loan check | `LoanCheck` component, `loanCoverage()` | `components/finance-checks.tsx`, `src/domain/project-finance.ts` |
| Tariff schedules | `KPLC_SCHEDULES`, `extractScheduleRates` | top of `studio-workbench.tsx` (move to a shared module if the sheet needs them) |
| Small summary tiles | `Kpi`, `HudItem` | `components/kpi.tsx`, `studio-workbench.tsx` |
| Save | `SaveProjectButton` | `components/save-project-button.tsx` |
| Sunshine card | `SolarResourceCard` | `components/solar-resource-card.tsx` |
| Grade and tornado | `DesignAssessmentCard`, `SensitivityTornado` | `components/` |

**Recommended refactor first (its own small PR):** `studio-workbench.tsx` is
about 930 lines. Move the Studio state (draft, site, load, ev, restore and
save to localStorage, `live`, `run`, the debounced simulate) into a hook,
`useStudioDesign()` in `src/features/studio/use-studio-design.ts`. Both the
Steps view and the Sheet view then consume it. Do this with no behaviour
change and the existing tests green before building the sheet.

---

## 6. Workbook to sheet mapping

| Workbook (sheet, section) | Sheet panel | Source of truth on the web |
|---|---|---|
| Sizing Calculator A: size input, load helper (daily kWh, peak kW, essential kW, backup hours, DoD) | A | `load` and `draft.essentialLoadKw` / `backupHours`; DoD comes from the battery catalog |
| Sizing Calculator B: inverter brand, voltage class, model, units | C | `draft.preferredBrand`, `architecture`, `selectedInverterId`, `installedInverterUnits` |
| Sizing Calculator C: PV array, panel W, panel count | C | `selectedPanelId`, `installedPanelCount`, `siteMaxPvKwp` from the drawn outline |
| Sizing Calculator D and H: battery, autonomy, discharge power, recharge, life | C (results in the right column) | `sizing.battery` (`nameplateKwh`, `usableKwh`, `maxPowerKw`, `backupHoursAtEndOfLife`) and its checks |
| Quotation & BOM | E | `sizing.bom`, `sizing.cost`, `quotationExtras` |
| Financial Analysis A and B2 (tariff build-up, KPLC category) | D | KPLC schedule select and `TariffBreakdown` |
| Financial Analysis B (loan) | D and right column | `debtFractionPct`, `loanInterestRatePct`, `loanTermYears`, `LoanCheck` |
| Financial Analysis C (NPV, IRR, LCOE, payback) | Right column | `run.preview.financial` |
| Cable Sizing | Right column, "details" | `sizing.cables` (already in the single-line diagram) |
| Client Report | Not on the sheet | The project's proposal; the sheet's "Save" leads there |

Things the workbook does that the website should **not** copy: flat 85%
self-consumption and a flat 4.3 kWh/kWp/day yield. The website's hourly
simulation and county sunshine are better, so keep them.

---

## 7. Suggested order of work (small PRs)

1. **Refactor**: `useStudioDesign()` hook with no behaviour change (section 5).
2. **Skeleton**: the Steps | Sheet switch, panels A to E rendering existing
   inputs read-only, and the sticky result column. Include an e2e test that
   switches views and back.
3. **Editing and live recalculation**: inputs editable, debounced simulation,
   busy state, no Calculate button in sheet view.
4. **Overrides**: section 4.4 controls with "Back to automatic", error
   messages from sizing, and unit tests for any new pure helper.
5. **Quotation panel**: editable extras, totals, cost per kWp.
6. **Phone layout and polish**: the 320/390/768/1280 overflow check (copy the
   one in `e2e/design-studio.spec.ts`), keyboard order, labels, and
   `aria-live` on the result column.
7. **Docs**: add a "Sizing sheet" row to `docs/DESIGN_STUDIO.md` and update
   `docs/NAVIGATION.md` if the switch changes any wording.

---

## 8. How to run and check

```bash
npm ci
npx tsc --noEmit -p .
npx eslint src --quiet
npx vitest run                         # about 1,540 tests, all must pass
npx vitest run src/features/studio src/domain   # quick loop
npm run dev                            # http://localhost:3000/workspace/studio (needs sign-in)
```

- Signed-in e2e: `npx playwright test e2e/design-studio.spec.ts`. It needs
  `E2E_AUTH_EMAIL` and `E2E_AUTH_PASSWORD` for a non-production account.
  Without them the spec skips.
- Note (November 2026): CI's `authenticated-browser` job returns HTTP 401
  because the `E2E_AUTH_*` repository secrets point at an account Neon Auth
  rejects. The repo owner must update those secrets. This is not a code
  problem.

---

## 9. Pitfalls already found (do not repeat them)

- The Studio summary bar intentionally shows "after power use" on step 1 of a
  fresh design (`hudSized`). In the sheet, show real sizes only once
  `dailyKwh > 0` comes from the user, a template or a loaded project.
- `studioDraft()` adds a `solarStudy` with the drawn outline's centroid
  (`locationConfirmed: true`), so the server can run the site's own weather
  study. Keep the sheet going through `studioDraft()` so this is not lost.
- A drawn outline caps PV through `siteMaxPvKwp`. An override above the cap
  must show the sizing error, not silently clip.
- The tariff all-in rate is `computeAllInRate()`. Never hand-add levies in a
  component.
- Money: `money()` in the workbench formats minor units (cents). Sizing costs
  are major units (KES). Do not mix them up.
- localStorage can be unavailable (private mode). Every read and write is
  already wrapped in try/catch, so keep it that way.

---

## 10. Out of scope

- A spreadsheet grid with formulas. This is a form laid out like a sheet, not
  Excel in the browser.
- Changing the sizing, dispatch or finance rules.
- New workspace navigation entries, or retiring the Steps view.
- Exporting to .xlsx. That may come later, from the saved project's report.
