import { CalculationExplanation } from "./calculation-explanation";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { formatCurrencyAmount } from "@/lib/format";
import { currencyExponent } from "../money-input";

export function ResultSummary({ inputs, outputs, showExplanation = true, showHeading = true }: { inputs: PreviewInputs; outputs: PreviewResult; showExplanation?: boolean; showHeading?: boolean }) {
  // Headline figures are rounded to whole currency units; detailed tables keep full precision.
  const money = (value: number) => formatCurrencyAmount(Math.round(value / 10 ** currencyExponent(inputs.site.currency)), inputs.site.currency, inputs.site.countryCode, 0);
  const notReady = <dd className="result-summary-empty">Add electricity prices</dd>;
  const hasPrice = outputs.financial.baselineCostDayMinor !== 0;
  const payback = outputs.financial.simplePaybackYears;
  return <><section className="result-summary" aria-label="Your estimated costs and savings">
    {showHeading && <><p className="eyebrow">Estimate</p>
    <h3>Your results at a glance</h3></>}
    <dl>
      <div><dt>Upfront cost</dt><dd>{money(inputs.financial.capexMinor)}</dd></div>
      <div><dt>{outputs.financial.savingsYear1Minor < 0 ? "Yearly extra energy cost" : "Yearly energy savings"}</dt>{hasPrice ? <dd>{money(Math.abs(outputs.financial.savingsYear1Minor))}</dd> : notReady}</div>
      <div><dt>Time to recover the cost</dt>{!hasPrice ? notReady : <dd>{payback === null ? `More than ${inputs.financial.analysisYears} years` : `${payback.toFixed(1)} years`}</dd>}</div>
    </dl>
    <p className="field-hint">Savings are estimated for the first year, before maintenance and replacement costs. Actual costs and performance may differ. Review the inputs and any concerns below before making a decision.</p>
  </section>{showExplanation && <CalculationExplanation inputs={inputs} outputs={outputs} />}</>;
}
