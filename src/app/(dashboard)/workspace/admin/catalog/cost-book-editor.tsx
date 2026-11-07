"use client";

import { useState, useTransition } from "react";
import type { CostBook } from "@/domain/sizing/catalog";
import { upsertCostBookAction } from "./actions";
import { num } from "./catalog-shared";

/** The cost book rates an operator may edit, in display order. */
const COST_MONEY_FIELDS: { key: EditableCostKey; label: string; per: string }[] = [
  { key: "mountingPerKwp", label: "Mounting", per: "per kWp" },
  { key: "mc4PerKwp", label: "MC4 connectors", per: "per kWp" },
  { key: "dcCombinerPerInverter", label: "DC combiner", per: "per inverter, when it takes more than 2 strings" },
  { key: "dcSpdPerInverter", label: "DC surge protection", per: "per inverter" },
  { key: "dcIsolatorPerInverter", label: "DC isolator", per: "per inverter" },
  { key: "mccbPerInverter", label: "MCCB", per: "per inverter, at 20 kW AC (scaled down for smaller sites)" },
  { key: "monitoringDonglePerInverter", label: "Monitoring dongle", per: "per inverter" },
  { key: "acDistributionBoard", label: "AC distribution board", per: "per 20 kW system (scaled down for smaller sites)" },
  { key: "acSpd", label: "AC surge protection", per: "per 20 kW system (scaled down for smaller sites)" },
  { key: "earthing", label: "Earthing", per: "per 20 kW system (scaled down for smaller sites)" },
  { key: "containment", label: "Containment", per: "per 20 kW system (scaled down for smaller sites)" },
  { key: "transport", label: "Transport", per: "per system" },
  { key: "permittingPerSystem", label: "Permitting & licensing", per: "per system" },
  { key: "fireAndSafetyPerSystem", label: "Fire & safety", per: "per system" },
  { key: "civilWorksPerSystem", label: "Civil works", per: "per system" },
  { key: "generatorIntegrationPerSystem", label: "Generator integration", per: "per system" },
  { key: "commissioningPerSystem", label: "Commissioning", per: "per system" },
  { key: "batteryRackPerBank", label: "Battery rack", per: "per bank" },
  { key: "batteryFusePerBank", label: "Battery fuse", per: "per bank" },
  { key: "batteryConnectorPerBank", label: "Battery connector", per: "per bank" },
];

type EditableCostKey = keyof Omit<CostBook, "currency" | "region" | "source">;
type EditableCostBook = Pick<CostBook, EditableCostKey>;

function toEditableCostBook(book: CostBook): EditableCostBook {
  const keys: EditableCostKey[] = [
    ...COST_MONEY_FIELDS.map((field) => field.key),
    "installationFrac",
    "vatFrac",
  ];
  return Object.fromEntries(
    keys.map((key) => [key, book[key]]),
  ) as EditableCostBook;
}

export function CostBookEditor({ costBook }: { costBook: CostBook }) {
  const [draft, setDraft] = useState<EditableCostBook>(toEditableCostBook(costBook));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const set = (k: EditableCostKey, v: number) => {
    setSaved(false);
    setDraft((d) => ({ ...d, [k]: v }));
  };

  function save() {
    setError(null);
    start(async () => {
      const res = await upsertCostBookAction(draft);
      if (res.error) { setError(res.error); return; }
      setSaved(true);
    });
  }

  const pct = (value: number) =>
    Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : "-";

  return (
    <div>
      <p className="admin-section-title">
        Balance-of-system rates, in {costBook.currency} ({costBook.region})
      </p>
      <p className="admin-hint">
        These rates apply to every quote the engine produces. Currency, region,
        and source identify the cost book and are not editable here.
      </p>

      <div className="admin-edit-grid">
        {COST_MONEY_FIELDS.map((field) => (
          <label key={field.key}>
            {field.label} <span className="admin-field-unit">({field.per})</span>
            <input
              type="number"
              value={draft[field.key]}
              onChange={(e) => set(field.key, num(e.target.value))}
            />
          </label>
        ))}
        <label>
          Installation <span className="admin-field-unit">(fraction = {pct(draft.installationFrac)})</span>
          <input
            type="number"
            step="0.01"
            value={draft.installationFrac}
            onChange={(e) => set("installationFrac", num(e.target.value))}
          />
        </label>
        <label>
          VAT <span className="admin-field-unit">(fraction = {pct(draft.vatFrac)})</span>
          <input
            type="number"
            step="0.01"
            value={draft.vatFrac}
            onChange={(e) => set("vatFrac", num(e.target.value))}
          />
        </label>
      </div>

      {error && <p className="admin-error">{error}</p>}
      {saved && !error && (
        <p className="admin-ok is-inline">
          Saved. Full assessments use these rates immediately.
        </p>
      )}
      <div className="admin-edit-actions">
        <button className="admin-btn admin-btn-primary" onClick={save} disabled={pending}>
          {pending ? "Saving..." : "Save rates"}
        </button>
        <button
          className="admin-btn"
          onClick={() => { setDraft(toEditableCostBook(costBook)); setError(null); setSaved(false); }}
          disabled={pending}
        >
          Undo Changes</button>
        
      </div>
    </div>
  );
}

// ── Main editor ──────────────────────────────────────────────────────────────
