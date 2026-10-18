import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { explainCalculation } from "@/domain/calculation-explanation";
export function CalculationExplanation({ inputs, outputs }: { inputs: PreviewInputs; outputs: PreviewResult }) {
  const findings = explainCalculation(inputs, outputs);
  if (findings.length === 0) return null;
  const urgent = findings.filter((finding) => finding.severity === "error").length;
  return <details className="simple-disclosure installer-checks" aria-label="Calculation explanations"><summary>Check with your installer ({findings.length}){urgent > 0 ? `, ${urgent} before buying` : ""}</summary><p>These explanations use this calculation, not live device measurements.</p><ul className="calculation-findings">{findings.map((finding, index) => <li key={index}><strong>{finding.severity === "error" ? "Resolve before buying: " : finding.severity === "warning" ? "Review: " : ""}{finding.title}</strong><p>{finding.evidence}</p><p><strong>Next step:</strong> {finding.action}</p></li>)}</ul></details>;
}
