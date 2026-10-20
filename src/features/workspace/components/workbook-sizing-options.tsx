"use client";

import Link from "next/link";
import type { PlanDraft } from "../plan-draft";
import { NumberField, Toggle } from "./assessment-controls";

export function WorkbookSizingOptions({ draft, onChange }: { draft: PlanDraft; onChange: (patch: Partial<PlanDraft>) => void }) {
  const extras = draft.quotationExtras ?? [];
  return <details className="engineering-details engineering-details-spaced">
    <summary>Battery performance and quotation options</summary>
    <div className="ws-form is-wide is-padded">
      <label><span className="field-name">Average load while solar is available (kW)</span><input type="number" min="0" max="100000" step="0.1" value={draft.daytimeLoadKw ?? ""} placeholder="Enter surveyed daytime load" onChange={e => onChange({ daytimeLoadKw: e.target.value === "" ? null : Number(e.target.value) })} /></label>
      <p>Recharge uses the lowest month of the selected solar profile. Leave daytime load blank to keep recharge unassessed.</p>
      <NumberField label="Battery cycles per day" value={draft.batteryCyclesPerDay ?? 1} min={0} max={10} step={0.1} onChange={v => onChange({ batteryCyclesPerDay: v })} />
      <NumberField label="Rated battery cycle life" value={draft.batteryRatedCycles ?? 6000} min={1} max={100000} onChange={v => onChange({ batteryRatedCycles: v })} />
      <NumberField label="Battery calendar-life assumption" suffix="years" value={draft.batteryCalendarYears ?? 10} min={1} max={50} onChange={v => onChange({ batteryCalendarYears: v })} />
      <button type="button" className="secondary-button" onClick={() => onChange({ batteryCyclesPerDay: draft.batteryCyclesPerDay ?? 1, batteryRatedCycles: draft.batteryRatedCycles ?? 6000, batteryCalendarYears: draft.batteryCalendarYears ?? 10 })}>Apply these life assumptions</button>
      <p>Confirm cycle life and calendar life for the selected product. These values do not change the financial model&apos;s replacement schedule automatically.</p>
      <button type="button" className="secondary-button" onClick={() => { const cycles = draft.batteryCyclesPerDay ?? 1; const life = Math.min(draft.batteryCalendarYears ?? 10, cycles === 0 ? (draft.batteryCalendarYears ?? 10) : (draft.batteryRatedCycles ?? 6000) / (365 * cycles)); onChange({ batteryReplacementYear: Math.max(1, Math.ceil(life)) }); }}>Use life estimate for financial replacement year</button>
      <label><span className="field-name">Site environment</span><select value={draft.siteEnvironment ?? "inland"} onChange={e => onChange({ siteEnvironment: e.target.value as "inland" | "coastal" })}><option value="inland">Inland</option><option value="coastal">Coastal</option></select></label>
      <Toggle label="Include civil works allowance" checked={draft.includeCivilWorks ?? true} onChange={v => onChange({ includeCivilWorks: v })} />
      <p className="ws-full-note">Generator integration follows the generator setting. Extra items must not repeat anything already in the equipment list.</p>
      <label><span className="field-name">Quotation VAT (%)</span><input type="number" min="0" max="100" step="0.1" value={draft.quotationVatPct ?? ""} placeholder="Use catalog tax rate" onChange={e => onChange({ quotationVatPct: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>
      <p><Link href="/workspace/microinverters">Plan a separate microinverter system and financing illustration</Link></p>
      <h4>Additional quotation items</h4>
      <p className="ws-full-note">Use complete installed prices in the catalog currency; the installation percentage is not added again to these items. Keep placeholders estimated until the supplier confirms them.</p>
      {extras.map((item, index) => {
        const edit = (patch: Partial<typeof item>) => onChange({ quotationExtras: extras.map((current, i) => i === index ? { ...current, ...patch } : current) });
        return <fieldset key={item.id} className="ws-fieldset-fluid"><legend>Item {index + 1}</legend>
          <label>Description<input value={item.description} maxLength={240} onChange={e => edit({ description: e.target.value })} /></label>
          <NumberField label="Quantity" value={item.quantity} min={0} max={1000000} step={0.1} onChange={v => edit({ quantity: v })} />
          <label>Unit<input value={item.unit} maxLength={30} onChange={e => edit({ unit: e.target.value })} /></label>
          <NumberField label="Unit price (catalog currency)" value={item.unitPrice} min={0} max={1000000000} step={0.01} onChange={v => edit({ unitPrice: v })} />
          <label>Price source<input value={item.source} maxLength={500} onChange={e => edit({ source: e.target.value })} /></label>
          <label>Pricing status<select value={item.confidence} onChange={e => edit({ confidence: e.target.value as typeof item.confidence })}><option value="estimated">Estimated</option><option value="indicative">Indicative</option><option value="confirmed">Supplier confirmed</option></select></label>
          <label>Price effective date<input type="date" value={item.effectiveFrom ?? ""} onChange={e => edit({ effectiveFrom: e.target.value || undefined })} /></label>
          <button type="button" className="secondary-button" onClick={() => onChange({ quotationExtras: extras.filter((_, i) => i !== index) })}>Remove item</button>
        </fieldset>;
      })}
      <button type="button" className="secondary-button" disabled={extras.length >= 30} onClick={() => onChange({ quotationExtras: [...extras, { id: crypto.randomUUID(), description: "Additional site scope", quantity: 0, unit: "lot", unitPrice: 0, source: "Awaiting supplier quote", confidence: "estimated" }] })}>Add quotation item</button>
    </div>
  </details>;
}
