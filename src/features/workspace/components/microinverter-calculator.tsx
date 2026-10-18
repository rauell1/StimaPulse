"use client";
import { useState } from "react";
import { sizeMicroinverterSystem, type MicroinverterRequest } from "@/domain/sizing/microinverter";
import { evaluateFinancingCase } from "@/domain/project-finance";
const initial: MicroinverterRequest = {
  targetAcKw: 5, model: "", acWattsPerUnit: 1000, panelsPerUnit: 2, maxUnitsPerBranch: 5,
  panelWatts: 450, panelVocV: 40, panelVmpV: 33, panelIscA: 14,
  maxDcVoltageV: null, mpptMinV: null, mpptMaxV: null, maxInputCurrentA: null, maxPanelWatts: null,
  minimumAmbientC: 10, vocTemperatureCoeffFracPerC: null,
  panelPrice: 0, inverterPrice: 0, installationAndBos: 0, vatFrac: 0.16,
};
const fields: Array<[keyof Omit<MicroinverterRequest, "model">, string]> = [
  ["targetAcKw", "Target AC power (kW)"], ["acWattsPerUnit", "Rated AC output per unit (W)"],
  ["panelsPerUnit", "Panels per unit (one panel per input)"], ["maxUnitsPerBranch", "Manufacturer maximum units per branch"],
  ["panelWatts", "Panel nameplate watts"], ["panelVocV", "Panel Voc (V)"], ["panelVmpV", "Panel Vmp (V)"], ["panelIscA", "Panel Isc (A)"],
  ["maxPanelWatts", "Maximum allowed panel watts per input"], ["maxDcVoltageV", "Absolute maximum DC voltage (V)"], ["mpptMinV", "MPPT minimum voltage (V)"], ["mpptMaxV", "MPPT maximum voltage (V)"],
  ["maxInputCurrentA", "Conservative allowable current per input (A)"], ["minimumAmbientC", "Minimum site temperature (C)"],
  ["vocTemperatureCoeffFracPerC", "Panel Voc temperature coefficient (fraction/C; e.g. -0.0029)"],
  ["panelPrice", "Panel unit price"], ["inverterPrice", "Microinverter unit price"], ["installationAndBos", "Complete BOS and installation quote"], ["vatFrac", "VAT fraction (0.16 = 16%)"],
];
const ELECTRICAL_STATUS_LABELS: Record<string, string> = {
  "not-assessed": "Not checked yet", "review-required": "Needs review", "screening-passed": "Passed screening",
};
const NOT_ASSESSED_WARNING = "Electrical compatibility is not assessed.";
export function MicroinverterCalculator() {
  const [input, setInput] = useState(initial);
  const [currency, setCurrency] = useState("KES");
  const [savings, setSavings] = useState(0);
  const [om, setOm] = useState(0);
  const [debtPct, setDebtPct] = useState(0);
  const [interestPct, setInterestPct] = useState(15);
  const [years, setYears] = useState(5);
  let result; let error;
  const sizingInput = { ...input, model: input.model.trim() || "Microinverters" };
  try { result = sizeMicroinverterSystem(sizingInput); } catch { error = "Check the equipment inputs; positive ratings and valid MPPT limits are required."; }
  const capexMinor = result ? Math.round(result.total * 100) : 0;
  const principalMinor = Math.round(capexMinor * debtPct / 100);
  const finance = result && capexMinor > 0 && Number.isFinite(savings) && savings >= 0 && savings <= 1_000_000_000 && Number.isFinite(om) && om >= 0 && om <= 1_000_000_000 && debtPct >= 0 && debtPct <= 100 && interestPct >= 0 && interestPct <= 100 && Number.isInteger(years) && years >= 1 && years <= 30
    ? evaluateFinancingCase({ projectCapexMinor: capexMinor, annualRevenueMinor: Math.round(savings * 100), annualOperatingCostMinor: Math.round(om * 100), analysisYears: 25, discountRateFrac: 0.12,
      structure: principalMinor > 0 ? { type: "loan", equityMinor: capexMinor - principalMinor, principalMinor, annualInterestFrac: interestPct / 100, tenorYears: years } : { type: "cash", equityMinor: capexMinor } }) : null;
  const notChecked = result?.electricalStatus === "not-assessed";
  const warnings = result ? result.warnings.filter(w => !(notChecked && w.startsWith(NOT_ASSESSED_WARNING))) : [];
  return <>
    <section className="ws-card micro-card" aria-labelledby="micro-inputs-title">
      <h2 id="micro-inputs-title">Equipment and prices</h2>
      <p className="ws-muted">Starting ratings are examples, not an approved equipment selection. This grid-connected architecture provides no battery backup during an outage. Confirm anti-islanding, export permission, branch protection and manufacturer limits.</p>
      <div className="ws-form micro-fields"><label>Quotation currency<input value={currency} maxLength={3} onChange={e => setCurrency(e.target.value.toUpperCase())} /></label><label>Supplier model<input value={input.model} placeholder="For example, the supplier model name" maxLength={120} onChange={e => setInput({ ...input, model: e.target.value })} /></label>
        {fields.map(([key, label]) => <label key={key}>{label}<input type="number" step="any" value={input[key] ?? ""} onChange={e => setInput({ ...input, [key]: e.target.value === "" && initial[key] === null ? null : Number(e.target.value) })} /></label>)}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
    {result && <section className="ws-card micro-card" aria-label="Microinverter results"><h2>Separate system results</h2><p>{result.units} microinverters, {result.panels} panels, {result.branches} AC {result.branches === 1 ? "branch" : "branches"}. {result.actualAcKw.toFixed(2)} kW AC / {result.pvKwp.toFixed(2)} kWp DC.</p><p>Electrical status: <strong>{ELECTRICAL_STATUS_LABELS[result.electricalStatus] ?? result.electricalStatus}</strong>.{notChecked && " Enter exact panel temperature coefficient and microinverter input limits from the datasheets."} Hot-weather MPPT, input power ratings and full branch/cable engineering still require verification.</p>{warnings.map(w => <p key={w} role="status">{w}</p>)}
      <div className="data-table-wrap micro-quote" tabIndex={0} aria-label="Microinverter quotation"><table className="data-table"><thead><tr><th>Item</th><th>Quantity</th><th>Amount ({currency})</th></tr></thead><tbody>{result.lineItems.map(item => <tr key={item.description}><td>{item.description}</td><td>{item.quantity}</td><td>{item.total.toFixed(2)}</td></tr>)}</tbody></table></div><p className="micro-total"><strong>Total including VAT: {currency} {result.total.toFixed(2)}</strong></p><p className="ws-muted">Prices are user-entered and require supplier confirmation. A zero rate means no cost allowance, not a free supplied item.</p>
      <h2>Optional financing</h2><p className="ws-muted">Enter annual avoided electricity costs from a separate energy assessment. This fixed annual cash-flow illustration excludes tariff escalation, degradation and replacements; discount rate 12%, period 25 years.</p>
      <div className="ws-form micro-fields">{[["Annual avoided electricity cost", savings, setSavings], ["Annual operating cost", om, setOm], ["Debt fraction (%)", debtPct, setDebtPct], ["Loan interest (%)", interestPct, setInterestPct], ["Loan term (years)", years, setYears]].map(([label, value, setter]) => <label key={label as string}>{label as string}<input type="number" min="0" value={value as number} onChange={e => (setter as (v: number) => void)(Number(e.target.value))} /></label>)}</div>
      {finance && <><p>Project NPV: {currency} {(finance.projectNpvMinor / 100).toFixed(2)}. Minimum DSCR: {Number.isFinite(finance.minimumDscr) ? finance.minimumDscr.toFixed(2) : "Not applicable to cash purchase"}.</p><p>Initial equity: {currency} {((capexMinor - principalMinor) / 100).toFixed(2)}. Annual loan payment: {currency} {((finance.cashflows[0]?.debtServiceMinor ?? 0) / 100).toFixed(2)}.</p></>}
      <button type="button" className="secondary-button" onClick={() => { const blob = new Blob([JSON.stringify({ inputs: sizingInput, currency, system: result, finance, financeAssumptions: { annualSavings: savings, annualOm: om, debtPct, interestPct, years, discountRate: 0.12, analysisYears: 25 }, status: "indicative-unreviewed" }, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "stimapulse-microinverter-quotation.json"; a.click(); URL.revokeObjectURL(url); }}>Download data (JSON)</button>
    </section>}
  </>;
}
