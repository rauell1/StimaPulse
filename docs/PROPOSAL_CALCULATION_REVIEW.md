# Proposal calculation review

## Implemented corrections

- The preview now uses the engine's discounted LCOE, including the entered degradation, O&M escalation and replacement schedule. It no longer computes a separate undiscounted result using a hardcoded degradation rate.
- Solar-resource sensitivities rerun dispatch and finance with fixed equipment. Payback is not divided by 0.9 or 1.1. Out-of-range solar resources are identified rather than silently capped.
- The engine and proposal charts share one yearly cash-flow ledger. It includes initial investment, gross operating savings, escalated O&M, scheduled replacements and discounting. Existing engine outputs are preserved.
- Proposal cash-flow charts cover the full analysis period, show negative years and keep the zero axis inside the plot even when every value is negative. Exact yearly figures are available in a table.
- Gross saving, annual net operating saving, lifetime operating surplus and lifetime cash flow after CAPEX are explicitly distinguished. The base scenario uses the stored run's financial summary.
- Quote composition uses the saved cost breakdown and flags differences between component totals, quoted total and the CAPEX used for finance. Currency-mismatched breakdowns are not reformatted as if they were local prices.
- Report printing expands supporting details and restores the screen state afterward.

## Source workbook audit

The supplied solar sizing workbook was reviewed without modifying it. All 919 formula cells were inventoried across seven sheets. None had a missing cached result, cached Excel error or literal broken-reference marker. This structural scan is not proof that all formulas are correct under all inputs.

An independent Python calculation reconciled 475 financial cells across 25 years, covering generation, tariff escalation, consumption-capped gross savings, O&M, battery/inverter replacements, insurance, discount factors, cash flows and cumulative totals. NPV also reconciled. These checks validate the saved input case, not arbitrary workbook edits.

Logic issues found in the workbook and deliberately not adopted:

1. Client Report B13 divides nominal battery capacity by peak load without applying usable depth of discharge, conversion losses or the power limit. Do not present this as warranted backup autonomy.
2. Financial Analysis W/Y multiply already-capped savings by 0.9/1.1. The favourable case can exceed the consumption cap. Sensitivity should rerun the energy balance before calculating money.
3. Financial Analysis C32/C33/C47/C56/C57 count negative cumulative years. A later replacement can make the cumulative balance negative again, so this is not a reliable first-crossing calculation for every input.
4. The financial table is fixed at 25 rows while the analysis-period input is editable. Replacement and loan formulas also need explicit term gating when the chosen horizon is shorter.
5. Financial Analysis C37 calls operating surplus divided by CAPEX ROI without subtracting the initial investment; C42 and the client report similarly label operating surplus as net savings. Define the basis before comparing these metrics.
6. Workbook notes identify estimated cable prices, incomplete lump-sum cost build-ups and approximate electrical assumptions. These are data-quality issues; arithmetic reconciliation cannot validate them.

No current tariff, supplier rate, warranty, loan approval or compliance claim was inferred from the workbook. The app's representative-day finance remains an annualised approximation, not a new independent scientific validation. Financing cases remain separate from this proposal's unlevered project cash flows. Insurance and recurring compliance expenses must be included in the entered annual operating-cost budget where applicable.
