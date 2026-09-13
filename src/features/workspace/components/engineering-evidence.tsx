"use client";
import { useState } from "react";
import { runAnnualSimulation } from "@/domain/annual-engine";

import { parseReferenceMonths, compareReference, auditEngineeringAssumptions, type EngineeringAssumptions } from "@/domain/reference-validation";
const initial: EngineeringAssumptions = { nominalKwh:0,usableKwh:0,minSocPercent:0,maxSocPercent:100,voltage:0,ampHours:0,chargeKw:0,dischargeKw:0,productionYear:1,financialYears:25,carbonYears:25,pvDegradationPercent:0,financialDegradationPercent:0,carbonDegradationPercent:0,exportAllowed:false,exportKwh:0,exportRate:0,exportEvidence:"" };
const labels: Record<string,string> = { nominalKwh:"Nominal battery kWh",usableKwh:"Usable battery kWh",minSocPercent:"Minimum SOC (%)",maxSocPercent:"Maximum SOC (%)",voltage:"Battery voltage (V)",ampHours:"Battery capacity (Ah)",chargeKw:"Maximum charge kW",dischargeKw:"Maximum discharge kW",productionYear:"Production modelling year",financialYears:"Financial lifetime (years)",carbonYears:"Carbon lifetime (years)",pvDegradationPercent:"PV degradation (%/year)",financialDegradationPercent:"Financial production degradation (%/year)",carbonDegradationPercent:"Carbon production degradation (%/year)",exportKwh:"Reference export (kWh/year)",exportRate:"Export tariff (currency units/kWh)" };
export function EngineeringEvidence() {
  const [inputs,setInputs] = useState(""); const [reference,setReference] = useState("");
  const [source,setSource] = useState(""); const [matched,setMatched] = useState(false);
  const [result,setResult] = useState<ReturnType<typeof compareReference> | null>(null);
  const [error,setError] = useState(""); const [assumptions,setAssumptions] = useState(initial);
  let warnings: string[] = []; try { warnings = auditEngineeringAssumptions(assumptions); } catch(e) { warnings = [e instanceof Error ? e.message : "Invalid assumptions"]; }
  return <section className="report-section">
    <h2>Engineering evidence review</h2><p>Review reference assumptions and compare a complete annual input dataset with external monthly results. This review stays in this browser and does not change the saved scenario.</p>
    <details><summary>Battery and modelling assumptions</summary><div className="sizing-grid">{Object.entries(labels).map(([key,label]) => <label key={key}>{label}<input type="number" min="0" step="any" value={assumptions[key as keyof EngineeringAssumptions] as number} onChange={e=>setAssumptions({...assumptions,[key]:e.target.value === "" ? NaN : Number(e.target.value)})} /></label>)}</div>
    <label><input type="checkbox" checked={assumptions.exportAllowed} onChange={e=>setAssumptions({...assumptions,exportAllowed:e.target.checked})} />Project permits export</label>
    <label>Export permission and tariff evidence<input value={assumptions.exportEvidence} onChange={e=>setAssumptions({...assumptions,exportEvidence:e.target.value})} /></label>
    {warnings.length ? warnings.map(w=><p key={w} role="note">{w}</p>) : <p>No arithmetic inconsistencies detected. Equipment compatibility and project evidence still require review.</p>}</details>
    <details><summary>Annual reference comparison</summary>
    <p>CSV columns: month,solarKwh,loadKwh,gridImportKwh,gridExportKwh. Supply all 12 months. solarKwh must mean AC inverter output before battery losses; PVsyst EArray and final delivered energy are different boundaries.</p>
    <label>Source, model version and weather dataset<input value={source} onChange={e=>{setSource(e.target.value);setResult(null);}} /></label>
    <label>Annual simulation inputs (JSON)<textarea rows={6} value={inputs} onChange={e=>{setInputs(e.target.value);setResult(null);}} /></label>
    <label>External monthly results (CSV)<textarea rows={6} value={reference} onChange={e=>{setReference(e.target.value);setResult(null);}} /></label>
    <label><input type="checkbox" checked={matched} onChange={e=>{setMatched(e.target.checked);setResult(null);}} />I have matched weather, load, modelling year, electrical energy boundaries, battery dispatch and export policy.</label>
    <button type="button" disabled={!matched || !source.trim()} onClick={()=>{setError("");setResult(null);try { if(inputs.length>10_000_000) throw new Error("Input exceeds 10 MB."); const months=parseReferenceMonths(reference); const simulation=runAnnualSimulation(JSON.parse(inputs));setResult(compareReference(simulation.months,months)); }catch(e){setError(e instanceof Error?e.message:"Comparison failed");}}}>Run comparison</button>
    {error?<p role="alert">{error}</p>:null}
    {result?<><p>Source: {source}. Differences are diagnostic, not a validation certificate. A zero reference has no percentage difference.</p><div style={{overflowX:"auto"}}><table><thead><tr><th>Month</th><th>Metric</th><th>Reference kWh</th><th>App kWh</th><th>Difference kWh</th><th>Difference %</th></tr></thead><tbody>{result.map(r=><tr key={`${r.month}-${r.metric}`}><td>{r.month}</td><td>{r.metric}</td><td>{r.reference.toFixed(2)}</td><td>{r.actual.toFixed(2)}</td><td>{r.deltaKwh.toFixed(2)}</td><td>{r.deltaPercent?.toFixed(2)??"N/A"}</td></tr>)}</tbody></table></div><button type="button" onClick={()=>window.print()}>Print review / save PDF</button></>:null}
    </details>
  </section>;
}
