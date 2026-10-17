import { CalculationExplanation } from "./calculation-explanation";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { formatMoneyMinor } from "@/lib/format";
import { currencyExponent } from "../money-input";

export function ResultSummary({ inputs, outputs, showExplanation = true }: { inputs: PreviewInputs; outputs: PreviewResult; showExplanation?: boolean }) {
  const money = (value: number) => formatMoneyMinor(value, inputs.site.currency, currencyExponent(inputs.site.currency), inputs.site.countryCode);
  const hasPrice = outputs.financial.baselineCostDayMinor !== 0;
  const payback = outputs.financial.simplePaybackYears;
  return <><section className="result-summary" aria-label="Your estimated costs and savings">
    <p className="eyebrow">Estimate</p>
    <h3>Your results at a glance</h3>
    <dl>
      <div><dt>Upfront cost</dt><dd>{money(inputs.financial.capexMinor)}</dd></div>
      <div><dt>{outputs.financial.savingsYear1Minor < 0 ? "Yearly extra energy cost" : "Yearly energy savings"}</dt><dd>{hasPrice ? money(Math.abs(outputs.financial.savingsYear1Minor)) : "Add electricity prices"}</dd></div>
      <div><dt>Time to recover the cost</dt><dd>{!hasPrice ? "Add electricity prices" : payback === null ? `Not reached within ${inputs.financial.analysisYears} years` : `${payback.toFixed(1)} years`}</dd></div>
    </dl>
    <p className="field-hint">Savings are estimated for the first year, before maintenance and replacement costs. Actual costs and performance may differ. Review the inputs and any concerns below before making a decision.</p>
  </section>{showExplanation && <CalculationExplanation inputs={inputs} outputs={outputs} />}</>;
}
