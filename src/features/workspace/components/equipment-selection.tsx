"use client";
import Link from "next/link";
import { EquipmentComparison } from "./equipment-comparison";
import styles from "@/features/equipment/equipment.module.css";
import type { SizingCatalog } from "@/domain/sizing/catalog";
import type { PlanDraft } from "../plan-draft";
export function EquipmentSelection({ draft, catalog, onChange }: { draft: PlanDraft; catalog: SizingCatalog; onChange: (patch: Partial<PlanDraft>) => void }) {
  const choices = [
    { key: "selectedInverterId", label: "Exact inverter model", products: catalog.inverters },
    { key: "selectedPanelId", label: "Exact solar panel model", products: catalog.panels },
    { key: "selectedBatteryId", label: "Exact battery model", products: catalog.batteries },
  ] as const;
  return <section className={`ws-card ${styles.selection}`}><h3>Equipment models</h3><p>Select an exact model to use its ratings. Changing a brand label alone does not configure an inverter.</p>
    <div className="ws-form" style={{ maxWidth: "none" }}>{choices.map(choice => <label key={choice.key}><span className="field-name">{choice.label}</span><select aria-label={choice.label} value={draft[choice.key] ?? ""} onChange={event => onChange({ [choice.key]: event.target.value || null, ...(event.target.value ? { autoSize: true } : {}) })}><option value="">Automatic catalog selection</option>{choice.products.map(product => <option key={product.id} value={product.id}>{product.brand} {product.model}{product.profile ? ` · user supplied, revision ${product.profile.revision}` : " · catalog"}</option>)}</select>{draft[choice.key] && !choice.products.some(product => product.id === draft[choice.key]) && <p role="alert">This revision is unavailable. Select a model again.</p>}</label>)}</div>
    <p>Private equipment is used when explicitly selected. Older revisions remain selectable so existing assessments keep their specifications.</p>
    <Link href={`/workspace/equipment?region=${draft.countryCode}`} className="text-link">Add or revise your equipment specifications</Link>
    <details className="engineering-details"><summary>Installed equipment quantities</summary><p>Select exact models before entering installed quantities. Leave blank for recommended quantities. Enter all battery layout fields together. Values describe the installation; they do not write settings to a device.</p><div className="ws-form" style={{ maxWidth: "none" }}>{([
      ["installedInverterUnits", "Installed inverter units"], ["installedPanelCount", "Installed panel count"], ["installedPanelsPerString", "Panels per string"],
      ["installedBatteryBanks", "Installed battery banks"], ["installedBatteryModulesPerBank", "Battery modules per bank"],
    ] as const).map(([key, label]) => <label key={key}>{label}<input type="number" min="1" step="1" value={draft[key] ?? ""} onChange={event => onChange({ [key]: event.target.value === "" ? undefined : Number(event.target.value), autoSize: true })} /></label>)}</div></details>
    <EquipmentComparison draft={draft} catalog={catalog} onChange={onChange} />
  </section>;
}
