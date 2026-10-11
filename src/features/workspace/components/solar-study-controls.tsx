"use client";
import type { PlanDraft } from "../plan-draft";
import { solarStudySchema, type SolarStudy } from "@/domain/solar-science";
import { NumberField } from "./assessment-controls";

export function SolarStudyControls({ draft, update }: { draft: PlanDraft; update: <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => void }) {
  const study = draft.solarStudy;
  const change = <K extends keyof SolarStudy>(key: K, value: SolarStudy[K]) => {
    if (study) update("solarStudy", { ...study, [key]: value, ...((key === "latitude" || key === "longitude") ? { locationConfirmed: false } : {}) });
  };
  return <details className="simple-disclosure">
    <summary>More accurate solar assessment (optional)</summary>
    <p className="field-hint">Use hourly weather for this location. Advanced panel studies stay in the background; results are saved with your assessment.</p>
    <label className="toggle-field"><input type="checkbox" checked={Boolean(study)} onChange={e => update("solarStudy", e.target.checked ? solarStudySchema.parse({ latitude: 0, longitude: 0, azimuthDeg: 0 }) : null)} />Use hourly weather</label>
    {study && <>
      <p className="field-hint">Enter the site coordinates from your map. The starting coordinates are not a confirmed site location.</p>
      <NumberField label="Latitude" value={study.latitude} min={-90} max={90} step={0.0001} onChange={v => change("latitude", v)} />
      <NumberField label="Longitude" value={study.longitude} min={-180} max={180} step={0.0001} onChange={v => change("longitude", v)} />
      <label className="toggle-field"><input type="checkbox" checked={study.locationConfirmed} onChange={e=>change("locationConfirmed",e.target.checked)} />These coordinates are the site location</label>
      <label><span className="field-name">Installation</span><select value={study.mode} onChange={e => change("mode", e.target.value as SolarStudy["mode"])}><option value="standard">Standard panels</option><option value="bifacial">Panels that collect sunlight on both sides</option><option value="carport">Solar carport with an illustrative shading study</option></select></label>
      <NumberField label="Panel slope" suffix="degrees" value={study.tiltDeg} max={90} onChange={v => change("tiltDeg", v)} />
      <label><span className="field-name">Panel direction</span><select value={study.azimuthDeg} onChange={e => change("azimuthDeg", Number(e.target.value))}><option value={0}>North</option><option value={90}>East</option><option value={180}>South</option><option value={270}>West</option></select></label>
      {study.mode !== "standard" && <details><summary>Panel layout details</summary>
        <NumberField label="Panel row height" suffix="metres" value={study.rowHeightM} min={0.5} max={10} step={0.1} onChange={v => change("rowHeightM", v)} />
        <NumberField label="Panel row width" suffix="metres" value={study.rowWidthM} min={0.5} max={10} step={0.1} onChange={v => change("rowWidthM", v)} />
        <NumberField label="Distance between row centres" suffix="metres" value={study.rowPitchM} min={1} max={30} step={0.1} onChange={v => change("rowPitchM", v)} />
        <NumberField label="Ground reflectivity" suffix="percent" value={study.albedo*100} max={90} onChange={v=>change("albedo",v/100)} />
        <NumberField label="Rear-side panel effectiveness" suffix="percent" value={study.bifaciality*100} max={100} onChange={v=>change("bifaciality",v/100)} />
        <p className="field-hint">Default ground reflectivity is 20% and rear-panel effectiveness is 70%. Confirm these with the installer.</p>
      </details>}
    </>}
  </details>;
}
