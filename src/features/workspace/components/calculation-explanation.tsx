import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { explainCalculation } from "@/domain/calculation-explanation";
export function CalculationExplanation({ inputs, outputs }: { inputs: PreviewInputs; outputs: PreviewResult }) {
  return <section className="ws-card" aria-label="Calculation explanations"><h3>What limits this result?</h3><p>These explanations use this calculation, not live device measurements.</p><ul className="calculation-findings">{explainCalculation(inputs, outputs).map((finding, index) => <li key={index}><strong>{finding.severity === "error" ? "Resolve before procurement: " : finding.severity === "warning" ? "Review: " : ""}{finding.title}</strong><p>{finding.evidence}</p><p><strong>Next step:</strong> {finding.action}</p></li>)}</ul></section>;
}
