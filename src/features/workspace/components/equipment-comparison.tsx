"use client";
import { useMemo, useState } from "react";
import type { SizingCatalog } from "@/domain/sizing/catalog";
import type { PlanDraft } from "../plan-draft";
import { compareEquipmentOption, type EquipmentChoices } from "../equipment-comparison";
import { formatCurrencyAmount } from "@/lib/format";
export function EquipmentComparison({ draft, catalog, onChange }: { draft: PlanDraft; catalog: SizingCatalog; onChange: (patch: Partial<PlanDraft>) => void }) {
  const [alternative, setAlternative] = useState<EquipmentChoices>({ selectedInverterId: draft.selectedInverterId, selectedPanelId: draft.selectedPanelId, selectedBatteryId: draft.selectedBatteryId });
  const baseline = useMemo(() => compareEquipmentOption(draft, catalog, { selectedInverterId: draft.selectedInverterId, selectedPanelId: draft.selectedPanelId, selectedBatteryId: draft.selectedBatteryId }), [draft, catalog]);
  const candidate = useMemo(() => compareEquipmentOption(draft, catalog, alternative), [draft, catalog, alternative]);
  const changed = (["selectedInverterId", "selectedPanelId", "selectedBatteryId"] as const).some(key => (alternative[key] ?? null) !== (draft[key] ?? null));
  if (!draft.autoSize) return <details className="engineering-details equipment-comparison"><summary>Compare an equipment alternative</summary><p>Equipment comparison uses exact model ratings and equipment-based sizing. Your current assessment uses manually entered capacities.</p><button type="button" className="secondary-button" onClick={() => onChange({ autoSize: true })}>Enable equipment-based sizing</button><p>Review the recalculated capacities before saving.</p></details>;
  return <details className="engineering-details equipment-comparison"><summary>Compare an equipment alternative</summary><p>Compare using the same demand, weather, tariffs and installation quantities. Sizing is recomputed for each choice; these are browser estimates, not saved server results. Automatic quantities may change with the model.</p>
    <div className="ws-form" style={{ maxWidth: "none" }}>{([
      ["selectedInverterId", "Alternative inverter", catalog.inverters], ["selectedPanelId", "Alternative panel", catalog.panels], ["selectedBatteryId", "Alternative battery", catalog.batteries],
    ] as const).map(([key, label, products]) => <label key={key}>{label}<select aria-label={label} value={alternative[key] ?? ""} onChange={event => setAlternative(current => ({ ...current, [key]: event.target.value || null }))}><option value="">Automatic catalog selection</option>{products.map(product => <option value={product.id} key={product.id}>{product.brand} {product.model}{product.profile ? ` (private revision ${product.profile.revision})` : ""}</option>)}</select></label>)}</div>
    <div className="equipment-comparison-grid" aria-live="polite">{[["Current equipment", baseline], ["Alternative equipment", candidate]].map(([label, option]) => {
      const result = option as typeof candidate;
      return <section className="ws-card" key={String(label)}><h4>{String(label)}</h4>{result.ok ? <><dl>
        <dt>Inverter</dt><dd>{result.sizing.inverter.product.brand} {result.sizing.inverter.product.model}; {result.sizing.inverter.units} units, {result.sizing.inverter.acKw.toFixed(1)} kW</dd>
        <dt>Solar</dt><dd>{result.sizing.pv.panelCount} panels, {result.sizing.pv.actualKwp.toFixed(1)} kWp</dd><dt>Usable battery</dt><dd>{result.sizing.battery.usableKwh.toFixed(1)} kWh</dd>
        <dt>Estimated generation</dt><dd>{result.outputs.dispatch.solarKwhDay.toFixed(1)} kWh/day</dd><dt>Grid imports</dt><dd>{result.outputs.dispatch.gridImportKwhDay.toFixed(1)} kWh/day</dd>
        <dt>Unmet site + EV energy</dt><dd>{(result.outputs.dispatch.unservedKwhDay + result.outputs.dispatch.evUnservedKwhDay).toFixed(1)} kWh/day</dd>
        <dt>Indicative equipment and installation cost</dt><dd>{result.sizing.cost.currency === result.inputs.site.currency ? formatCurrencyAmount(result.sizing.cost.total, result.sizing.cost.currency, draft.countryCode, 2) : `Unavailable in project currency; catalog uses ${result.sizing.cost.currency}`}</dd>
      </dl><p>{result.sizing.equipmentCompatibility?.filter(c => c.status !== "pass").length ?? 0} compatibility checks require review. Review the full calculation before purchase.</p></> : <p role="status">{result.error}</p>}</section>;
    })}</div>
    {changed && baseline.ok && candidate.ok && <p role="status">Alternative versus current: solar capacity {(candidate.sizing.pv.actualKwp - baseline.sizing.pv.actualKwp).toFixed(1)} kWp; inverter capacity {(candidate.sizing.inverter.acKw - baseline.sizing.inverter.acKw).toFixed(1)} kW; usable storage {(candidate.sizing.battery.usableKwh - baseline.sizing.battery.usableKwh).toFixed(1)} kWh; grid imports {(candidate.outputs.dispatch.gridImportKwhDay - baseline.outputs.dispatch.gridImportKwhDay).toFixed(1)} kWh/day. Positive values are increases; negative values are decreases.</p>}
    <button type="button" className="secondary-button" disabled={!changed || !baseline.ok || !candidate.ok} onClick={() => onChange({ ...alternative, autoSize: true })}>Use alternative in this assessment</button><p>Using an alternative edits this assessment only. Calculate again to save updated results.</p>
  </details>;
}
