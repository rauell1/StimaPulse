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

  return (
    <section className={`equipment-selection-block ${styles.selection}`}>
      <div className="equipment-selection-header">
        <h3>Equipment models</h3>
        <p className="ws-muted">Pick an exact model to use its ratings, or leave it on automatic catalog selection.</p>
      </div>
      <div className="equipment-model-grid">
        {choices.map((choice) => (
          <label key={choice.key} className="equipment-model-field">
            <span className="field-name">{choice.label}</span>
            <select
              aria-label={choice.label}
              value={draft[choice.key] ?? ""}
              onChange={(event) =>
                onChange({
                  [choice.key]: event.target.value || null,
                  ...(event.target.value ? { autoSize: true } : {}),
                })
              }
            >
              <option value="">Automatic catalog selection</option>
              {choice.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.brand} {product.model}
                  {product.profile ? ` (user supplied, rev ${product.profile.revision})` : " (catalog)"}
                </option>
              ))}
            </select>
            {draft[choice.key] && !choice.products.some((product) => product.id === draft[choice.key]) && (
              <p role="alert" className="field-error">This revision is unavailable. Select a model again.</p>
            )}
          </label>
        ))}
      </div>
      <div className="equipment-actions-row">
        <span className="equipment-helper-note">Your own saved equipment appears in these lists.</span>
        <Link href={`/workspace/equipment?region=${draft.countryCode}`} className="equipment-manage-link">
          Add or revise your equipment specifications
        </Link>
      </div>
      <details className="engineering-details installed-quantities-drawer">
        <summary>Installed equipment quantities</summary>
        <p className="field-hint">
          Select exact models before entering installed quantities. Leave blank for recommended quantities. Enter all battery layout fields together. Values describe the installation; they do not write settings to a device.
        </p>
        <div className="installed-quantities-grid">
          {([
            ["installedInverterUnits", "Installed inverter units"],
            ["installedPanelCount", "Installed panel count"],
            ["installedPanelsPerString", "Panels per string"],
            ["installedBatteryBanks", "Installed battery banks"],
            ["installedBatteryModulesPerBank", "Battery modules per bank"],
          ] as const).map(([key, label]) => (
            <label key={key}>
              <span className="field-name">{label}</span>
              <input
                type="number"
                min="1"
                step="1"
                value={draft[key] ?? ""}
                placeholder="Automatic"
                onChange={(event) =>
                  onChange({
                    [key]: event.target.value === "" ? undefined : Number(event.target.value),
                    autoSize: true,
                  })
                }
              />
            </label>
          ))}
        </div>
      </details>
      <EquipmentComparison draft={draft} catalog={catalog} onChange={onChange} />
    </section>
  );
}
