"use client";
import Link from "next/link";
import { EquipmentComparison } from "./equipment-comparison";
import styles from "@/features/equipment/equipment.module.css";
import type { BatteryProduct, InverterProduct, PanelProduct, SizingCatalog } from "@/domain/sizing/catalog";
import type { PlanDraft } from "../plan-draft";

function formatInverterLabel(p: InverterProduct) {
  const kind = p.batteryClass === "none" ? "Grid-tied" : `${p.batteryClass} hybrid`;
  const suffix = p.profile ? ` · rev ${p.profile.revision}` : "";
  return `${p.brand} ${p.model} · ${p.ratedAcKw} kW ${p.phase} (${kind})${suffix}`;
}

function formatPanelLabel(p: PanelProduct) {
  const suffix = p.profile ? ` · rev ${p.profile.revision}` : "";
  return `${p.brand} ${p.model} · ${p.watts} W${suffix}`;
}

function formatBatteryLabel(p: BatteryProduct) {
  const suffix = p.profile ? ` · rev ${p.profile.revision}` : "";
  return `${p.brand} ${p.model} · ${p.moduleKwh} kWh (${p.batteryClass})${suffix}`;
}

function renderGroupedOptions<T extends { id: string; brand: string; profile?: { revision: number } }>(
  products: readonly T[],
  formatLabel: (product: T) => string,
) {
  const custom = products.filter((p) => Boolean(p.profile));
  const standard = products.filter((p) => !p.profile);
  const brands = Array.from(new Set(standard.map((p) => p.brand))).filter(Boolean).sort();
  return (
    <>
      {custom.length > 0 && (
        <optgroup label="Your saved equipment">
          {custom.map((product) => (
            <option key={product.id} value={product.id}>
              {formatLabel(product)}
            </option>
          ))}
        </optgroup>
      )}
      {brands.map((brand) => (
        <optgroup key={brand} label={brand}>
          {standard
            .filter((p) => p.brand === brand)
            .map((product) => (
              <option key={product.id} value={product.id}>
                {formatLabel(product)}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  );
}

export function EquipmentSelection({ draft, catalog, onChange }: { draft: PlanDraft; catalog: SizingCatalog; onChange: (patch: Partial<PlanDraft>) => void }) {
  const choices = [
    {
      key: "selectedInverterId" as const,
      label: "Exact inverter model",
      products: catalog.inverters,
      options: renderGroupedOptions(catalog.inverters, formatInverterLabel),
    },
    {
      key: "selectedPanelId" as const,
      label: "Exact solar panel model",
      products: catalog.panels,
      options: renderGroupedOptions(catalog.panels, formatPanelLabel),
    },
    {
      key: "selectedBatteryId" as const,
      label: "Exact battery model",
      products: catalog.batteries,
      options: renderGroupedOptions(catalog.batteries, formatBatteryLabel),
    },
  ];

  return (
    <section className={`equipment-selection-block ${styles.selection}`}>
      <div className="equipment-selection-header">
        <h3>Equipment models</h3>
        <p className="ws-muted">Pick an exact model by brand and rating, or leave it on automatic catalog selection.</p>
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
              <option value="">Automatic catalog selection (recommended)</option>
              {choice.options}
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
