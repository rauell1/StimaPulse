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
const label = (key: keyof Omit<MicroinverterRequest, "model">) => fields.find(([k]) => k === key)![1];
/** Input groups, in the order a designer fills them in. */
const GROUPS: Array<{ title: string; keys: Array<keyof Omit<MicroinverterRequest, "model">> }> = [
  { title: "System", keys: ["targetAcKw", "acWattsPerUnit", "panelsPerUnit", "maxUnitsPerBranch"] },
  { title: "Panel", keys: ["panelWatts", "panelVocV", "panelVmpV", "panelIscA", "vocTemperatureCoeffFracPerC"] },
  { title: "Microinverter limits", keys: ["maxPanelWatts", "maxDcVoltageV", "mpptMinV", "mpptMaxV", "maxInputCurrentA", "minimumAmbientC"] },
  { title: "Prices", keys: ["panelPrice", "inverterPrice", "installationAndBos", "vatFrac"] },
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
  const money = (value: number) => `${currency} ${value.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const field = (key: keyof Omit<MicroinverterRequest, "model">) => <label key={key}>{label(key)}<input type="number" step="any" value={input[key] ?? ""} onChange={e => setInput({ ...input, [key]: e.target.value === "" && initial[key] === null ? null : Number(e.target.value) })} /></label>;
  return <div className="micro-layout">
    <section className="micro-inputs" aria-labelledby="micro-inputs-title">
      <h2 id="micro-inputs-title">Equipment and prices</h2>
      <p className="ws-muted">Starting ratings are examples, not an approved equipment selection. This grid-connected architecture provides no battery backup during an outage. Confirm anti-islanding, export permission, branch protection and manufacturer limits.</p>
      <fieldset className="micro-group"><legend>Quotation</legend><div className="micro-grid">
        <label>Quotation currency<input value={currency} maxLength={3} onChange={e => setCurrency(e.target.value.toUpperCase())} /></label>
        <label>Supplier model<input value={input.model} placeholder="Supplier model name" maxLength={120} onChange={e => setInput({ ...input, model: e.target.value })} /></label>
      </div></fieldset>
      {GROUPS.map(group => <fieldset className="micro-group" key={group.title}><legend>{group.title}</legend><div className="micro-grid">{group.keys.map(field)}</div></fieldset>)}
      <fieldset className="micro-group"><legend>Financing</legend>
        <p className="field-hint">Annual avoided electricity cost comes from a separate energy assessment. This fixed annual cash-flow illustration excludes tariff escalation, degradation and replacements; discount rate 12%, period 25 years.</p>
        <div className="micro-grid">{[["Annual avoided electricity cost", savings, setSavings], ["Annual operating cost", om, setOm], ["Debt fraction (%)", debtPct, setDebtPct], ["Loan interest (%)", interestPct, setInterestPct], ["Loan term (years)", years, setYears]].map(([text, value, setter]) => <label key={text as string}>{text as string}<input type="number" min="0" value={value as number} onChange={e => (setter as (v: number) => void)(Number(e.target.value))} /></label>)}</div>
      </fieldset>
    </section>
    <aside className="micro-results" aria-label="Microinverter results">
      <p className="micro-results-label">Separate system results</p>
      {error && <p role="alert" className="micro-error">{error}</p>}
      {result && <>
        <dl className="micro-figures">
          <div><dt>Microinverters</dt><dd>{result.units}</dd></div>
          <div><dt>Panels</dt><dd>{result.panels}</dd></div>
          <div><dt>AC branches</dt><dd>{result.branches}</dd></div>
          <div><dt>AC / DC</dt><dd>{result.actualAcKw.toFixed(2)} kW<small>{result.pvKwp.toFixed(2)} kWp</small></dd></div>
        </dl>
        <p className="micro-status" data-status={result.electricalStatus}><strong>{ELECTRICAL_STATUS_LABELS[result.electricalStatus] ?? result.electricalStatus}</strong>{notChecked ? " Enter the exact panel temperature coefficient and microinverter input limits from the datasheets." : ""} Hot-weather MPPT, input power ratings and full branch and cable engineering still require verification.</p>
        {warnings.map(w => <p key={w} role="status" className="micro-warning">{w}</p>)}
        <ul className="micro-quote" aria-label="Microinverter quotation">{result.lineItems.map(item => <li key={item.description}><span>{item.description}<small>Quantity {item.quantity}</small></span><strong>{money(item.total)}</strong></li>)}</ul>
        <p className="micro-total"><span>Total including VAT</span><strong>{money(result.total)}</strong></p>
        <p className="micro-note">Prices are user-entered and require supplier confirmation. A zero rate means no cost allowance, not a free supplied item.</p>
        {finance && <dl className="micro-finance">
          <div><dt>Project NPV</dt><dd>{money(finance.projectNpvMinor / 100)}</dd></div>
          <div><dt>Minimum DSCR</dt><dd>{Number.isFinite(finance.minimumDscr) ? finance.minimumDscr.toFixed(2) : "Not applicable to cash purchase"}</dd></div>
          <div><dt>Initial equity</dt><dd>{money((capexMinor - principalMinor) / 100)}</dd></div>
          <div><dt>Annual loan payment</dt><dd>{money((finance.cashflows[0]?.debtServiceMinor ?? 0) / 100)}</dd></div>
        </dl>}
        <button type="button" className="secondary-button micro-download" onClick={() => { const blob = new Blob([JSON.stringify({ inputs: sizingInput, currency, system: result, finance, financeAssumptions: { annualSavings: savings, annualOm: om, debtPct, interestPct, years, discountRate: 0.12, analysisYears: 25 }, status: "indicative-unreviewed" }, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "stimapulse-microinverter-quotation.json"; a.click(); URL.revokeObjectURL(url); }}>Download data (JSON)</button>
      </>}
    </aside>
  </div>;
}
