"use client";

import { useRef, useState, useTransition } from "react";
import {
  upsertInverterAction,
  deleteInverterAction,
  upsertPanelAction,
  deletePanelAction,
  upsertBatteryAction,
  deleteBatteryAction,
  exportCatalogAction,
  importCatalogAction,
  upsertCostBookAction,
  adjustPricesAction,
  resetCatalogAction,
  upsertEvChargerAction,
  deleteEvChargerAction,
} from "./actions";
import { matchesQuery } from "./matches-query";
import { suggestDuplicateId } from "./duplicate-id";
import type {
  InverterProduct,
  PanelProduct,
  BatteryProduct,
  EvChargerProduct,
  Architecture,
  Phase,
  BatteryClass,
  DataConfidence,
  CatalogAuditEntry,
  CatalogItemGovernance,
  CostBook,
} from "@/domain/sizing/catalog";

type Tab = "inverters" | "panels" | "batteries" | "ev-chargers" | "costs" | "history";

interface Props {
  inverters: InverterProduct[];
  panels: PanelProduct[];
  batteries: BatteryProduct[];
  evChargers: EvChargerProduct[];
  costBook: CostBook;
  auditLog: CatalogAuditEntry[];
  isReadOnly?: boolean;
}

/** The cost book rates an operator may edit, in display order. */
const COST_MONEY_FIELDS: { key: EditableCostKey; label: string; per: string }[] = [
  { key: "mountingPerKwp", label: "Mounting", per: "per kWp" },
  { key: "mc4PerKwp", label: "MC4 connectors", per: "per kWp" },
  { key: "dcCombinerPerInverter", label: "DC combiner", per: "per inverter" },
  { key: "dcSpdPerInverter", label: "DC surge protection", per: "per inverter" },
  { key: "dcIsolatorPerInverter", label: "DC isolator", per: "per inverter" },
  { key: "mccbPerInverter", label: "MCCB", per: "per inverter" },
  { key: "monitoringDonglePerInverter", label: "Monitoring dongle", per: "per inverter" },
  { key: "acDistributionBoard", label: "AC distribution board", per: "per system" },
  { key: "acSpd", label: "AC surge protection", per: "per system" },
  { key: "earthing", label: "Earthing", per: "per system" },
  { key: "containment", label: "Containment", per: "per system" },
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

/** Operator-added products are live; the server applies the same default. */
const NEW_ITEM_GOVERNANCE: CatalogItemGovernance = {
  lifecycleStatus: "active",
  referenceUrl: null,
  replacedById: null,
};

/**
 * Parses a numeric field. An empty or malformed entry becomes NaN rather
 * than a silent 0, so the server rejects it with a field-specific message
 * instead of writing a wrong price.
 */
function num(value: string): number {
  if (value.trim() === "") return Number.NaN;
  return Number(value);
}

function SearchBox({
  value,
  onChange,
  shown,
  total,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  shown: number;
  total: number;
  placeholder: string;
}) {
  return (
    <div className="admin-search">
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="admin-search-count">
        {shown === total ? `${total} items` : `${shown} of ${total}`}
      </span>
      {value && (
        <button className="admin-btn" onClick={() => onChange("")}>Clear</button>
      )}
    </div>
  );
}

const CONFIDENCE_OPTIONS: DataConfidence[] = ["confirmed", "indicative", "estimated"];
const ARCH_OPTIONS: Architecture[] = ["hybrid", "grid-tied", "off-grid"];
const PHASE_OPTIONS: Phase[] = ["1P", "3P"];
const BATT_CLASS_OPTIONS: BatteryClass[] = ["LV", "HV", "none"];
const BRANDS = ["Deye", "Solis", "Jinko", "GoodWe", "Huawei"] as const;

function fmt(n: number) {
  return n.toLocaleString();
}

// ── Inverter editor ──────────────────────────────────────────────────────────

function InverterRow({
  inv,
  onSaved,
  onDeleted,
  onDuplicate,
}: {
  inv: InverterProduct;
  onSaved: (updated: InverterProduct) => void;
  onDeleted: () => void;
  onDuplicate: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<InverterProduct>({ ...inv });
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save() {
    start(async () => {
      const res = await upsertInverterAction(draft, inv.id);
      if (res.error) { setError(res.error); return; }
      setEditing(false);
      onSaved(draft);
    });
  }

  function remove() {
    if (!confirm(`Delete inverter "${inv.id}"?`)) return;
    start(async () => {
      const res = await deleteInverterAction(inv.id);
      if (res.error) { setError(res.error); return; }
      onDeleted();
    });
  }

  if (!editing) {
    return (
      <tr>
        <td className="admin-cell"><code style={{ fontSize: 11 }}>{inv.id}</code></td>
        <td className="admin-cell">{inv.brand}</td>
        <td className="admin-cell">{inv.model}</td>
        <td className="admin-cell">{inv.architecture}</td>
        <td className="admin-cell">{inv.phase}</td>
        <td className="admin-cell" style={{ textAlign: "right" }}>{inv.ratedAcKw} kW</td>
        <td className="admin-cell" style={{ textAlign: "right" }}>{fmt(inv.price)}</td>
        <td className="admin-cell">
          <span className={`conf-badge conf-${inv.confidence}`}>{inv.confidence}</span>
        </td>
        <td className="admin-cell">
          <button className="admin-btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="admin-btn" onClick={onDuplicate}>Dup</button>
          <button className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>Del</button>
        </td>
      </tr>
    );
  }

  const set = (k: keyof InverterProduct, v: unknown) =>
    setDraft((d) => ({ ...d, [k]: v }));

  return (
    <tr className="admin-edit-row">
      <td colSpan={9}>
        <div className="admin-edit-grid">
          <label>ID<input value={draft.id} onChange={(e) => set("id", e.target.value)} /></label>
          <label>Brand
            <select value={draft.brand} onChange={(e) => set("brand", e.target.value)}>
              {BRANDS.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label>Model<input value={draft.model} onChange={(e) => set("model", e.target.value)} /></label>
          <label>Architecture
            <select value={draft.architecture} onChange={(e) => set("architecture", e.target.value as Architecture)}>
              {ARCH_OPTIONS.map((a) => <option key={a}>{a}</option>)}
            </select>
          </label>
          <label>Phase
            <select value={draft.phase} onChange={(e) => set("phase", e.target.value as Phase)}>
              {PHASE_OPTIONS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>Battery class
            <select value={draft.batteryClass} onChange={(e) => set("batteryClass", e.target.value as BatteryClass)}>
              {BATT_CLASS_OPTIONS.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label>Rated AC kW<input type="number" value={draft.ratedAcKw} onChange={(e) => set("ratedAcKw", num(e.target.value))} /></label>
          <label>Max PV kWp<input type="number" value={draft.maxPvKwp} onChange={(e) => set("maxPvKwp", num(e.target.value))} /></label>
          <label>MPPTs<input type="number" value={draft.mpptCount} onChange={(e) => set("mpptCount", num(e.target.value))} /></label>
          <label>Max parallel units<input type="number" value={draft.maxParallelUnits} onChange={(e) => set("maxParallelUnits", num(e.target.value))} /></label>
          <label>Max batt A<input type="number" value={draft.maxBatteryCurrentA} onChange={(e) => set("maxBatteryCurrentA", num(e.target.value))} /></label>
          <label>Batt V min<input type="number" value={draft.batteryVoltageMinV ?? ""} onChange={(e) => set("batteryVoltageMinV", e.target.value ? num(e.target.value) : null)} /></label>
          <label>Batt V max<input type="number" value={draft.batteryVoltageMaxV ?? ""} onChange={(e) => set("batteryVoltageMaxV", e.target.value ? num(e.target.value) : null)} /></label>
          <label>Efficiency<input type="number" step="0.001" value={draft.efficiencyFrac} onChange={(e) => set("efficiencyFrac", num(e.target.value))} /></label>
          <label>Price (KES)<input type="number" value={draft.price} onChange={(e) => set("price", num(e.target.value))} /></label>
          <label>Confidence
            <select value={draft.confidence} onChange={(e) => set("confidence", e.target.value as DataConfidence)}>
              {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="admin-error">{error}</p>}
        <div className="admin-edit-actions">
          <button className="admin-btn admin-btn-primary" onClick={save} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
          <button className="admin-btn" onClick={() => { setEditing(false); setDraft({ ...inv }); }}>Cancel</button>
        </div>
      </td>
    </tr>
  );
}

// ── Panel editor ─────────────────────────────────────────────────────────────

function PanelRow({
  panel,
  onSaved,
  onDeleted,
  onDuplicate,
}: {
  panel: PanelProduct;
  onSaved: (updated: PanelProduct) => void;
  onDeleted: () => void;
  onDuplicate: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PanelProduct>({ ...panel });
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save() {
    start(async () => {
      const res = await upsertPanelAction(draft, panel.id);
      if (res.error) { setError(res.error); return; }
      setEditing(false);
      onSaved(draft);
    });
  }

  function remove() {
    if (!confirm(`Delete panel "${panel.id}"?`)) return;
    start(async () => {
      const res = await deletePanelAction(panel.id);
      if (res.error) { setError(res.error); return; }
      onDeleted();
    });
  }

  const set = (k: keyof PanelProduct, v: unknown) =>
    setDraft((d) => ({ ...d, [k]: v }));

  if (!editing) {
    return (
      <tr>
        <td className="admin-cell"><code style={{ fontSize: 11 }}>{panel.id}</code></td>
        <td className="admin-cell">{panel.brand}</td>
        <td className="admin-cell">{panel.model}</td>
        <td className="admin-cell" style={{ textAlign: "right" }}>{panel.watts} W</td>
        <td className="admin-cell" style={{ textAlign: "right" }}>{fmt(panel.price)}</td>
        <td className="admin-cell">
          <span className={`conf-badge conf-${panel.confidence}`}>{panel.confidence}</span>
        </td>
        <td className="admin-cell">
          <button className="admin-btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="admin-btn" onClick={onDuplicate}>Dup</button>
          <button className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>Del</button>
        </td>
      </tr>
    );
  }

  return (
    <tr className="admin-edit-row">
      <td colSpan={7}>
        <div className="admin-edit-grid">
          <label>ID<input value={draft.id} onChange={(e) => set("id", e.target.value)} /></label>
          <label>Brand<input value={draft.brand} onChange={(e) => set("brand", e.target.value)} /></label>
          <label>Model<input value={draft.model} onChange={(e) => set("model", e.target.value)} /></label>
          <label>Watts<input type="number" value={draft.watts} onChange={(e) => set("watts", num(e.target.value))} /></label>
          <label>Vmp (V)<input type="number" step="0.01" value={draft.vmpV} onChange={(e) => set("vmpV", num(e.target.value))} /></label>
          <label>Voc (V)<input type="number" step="0.01" value={draft.vocV} onChange={(e) => set("vocV", num(e.target.value))} /></label>
          <label>Isc (A)<input type="number" step="0.01" value={draft.iscA} onChange={(e) => set("iscA", num(e.target.value))} /></label>
          <label>Gamma (%/C)<input type="number" step="0.0001" value={draft.gammaFracPerC} onChange={(e) => set("gammaFracPerC", num(e.target.value))} /></label>
          <label>Price (KES)<input type="number" value={draft.price} onChange={(e) => set("price", num(e.target.value))} /></label>
          <label>Confidence
            <select value={draft.confidence} onChange={(e) => set("confidence", e.target.value as DataConfidence)}>
              {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="admin-error">{error}</p>}
        <div className="admin-edit-actions">
          <button className="admin-btn admin-btn-primary" onClick={save} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
          <button className="admin-btn" onClick={() => { setEditing(false); setDraft({ ...panel }); }}>Cancel</button>
        </div>
      </td>
    </tr>
  );
}

// ── Battery editor ───────────────────────────────────────────────────────────

function BatteryRow({
  battery,
  onSaved,
  onDeleted,
  onDuplicate,
}: {
  battery: BatteryProduct;
  onSaved: (updated: BatteryProduct) => void;
  onDeleted: () => void;
  onDuplicate: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BatteryProduct>({ ...battery });
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save() {
    start(async () => {
      const res = await upsertBatteryAction(draft, battery.id);
      if (res.error) { setError(res.error); return; }
      setEditing(false);
      onSaved(draft);
    });
  }

  function remove() {
    if (!confirm(`Delete battery "${battery.id}"?`)) return;
    start(async () => {
      const res = await deleteBatteryAction(battery.id);
      if (res.error) { setError(res.error); return; }
      onDeleted();
    });
  }

  const set = (k: keyof BatteryProduct, v: unknown) =>
    setDraft((d) => ({ ...d, [k]: v }));

  if (!editing) {
    return (
      <tr>
        <td className="admin-cell"><code style={{ fontSize: 11 }}>{battery.id}</code></td>
        <td className="admin-cell">{battery.brand}</td>
        <td className="admin-cell">{battery.model}</td>
        <td className="admin-cell">{battery.batteryClass}</td>
        <td className="admin-cell" style={{ textAlign: "right" }}>{battery.moduleKwh} kWh</td>
        <td className="admin-cell" style={{ textAlign: "right" }}>{fmt(battery.price)}</td>
        <td className="admin-cell">
          <span className={`conf-badge conf-${battery.confidence}`}>{battery.confidence}</span>
        </td>
        <td className="admin-cell">
          <button className="admin-btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="admin-btn" onClick={onDuplicate}>Dup</button>
          <button className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>Del</button>
        </td>
      </tr>
    );
  }

  return (
    <tr className="admin-edit-row">
      <td colSpan={8}>
        <div className="admin-edit-grid">
          <label>ID<input value={draft.id} onChange={(e) => set("id", e.target.value)} /></label>
          <label>Brand<input value={draft.brand} onChange={(e) => set("brand", e.target.value)} /></label>
          <label>Model<input value={draft.model} onChange={(e) => set("model", e.target.value)} /></label>
          <label>Class
            <select value={draft.batteryClass} onChange={(e) => set("batteryClass", e.target.value as Exclude<BatteryClass, "none">)}>
              {["LV", "HV"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Module kWh<input type="number" step="0.01" value={draft.moduleKwh} onChange={(e) => set("moduleKwh", num(e.target.value))} /></label>
          <label>Module V<input type="number" step="0.1" value={draft.moduleVoltageV} onChange={(e) => set("moduleVoltageV", num(e.target.value))} /></label>
          <label>Min modules/bank<input type="number" value={draft.minModulesPerBank} onChange={(e) => set("minModulesPerBank", num(e.target.value))} /></label>
          <label>Max modules/bank<input type="number" value={draft.maxModulesPerBank} onChange={(e) => set("maxModulesPerBank", num(e.target.value))} /></label>
          <label>Max banks<input type="number" value={draft.maxBanks} onChange={(e) => set("maxBanks", num(e.target.value))} /></label>
          <label>Max cont C<input type="number" step="0.1" value={draft.maxContinuousC} onChange={(e) => set("maxContinuousC", num(e.target.value))} /></label>
          <label>Price (KES)<input type="number" value={draft.price} onChange={(e) => set("price", num(e.target.value))} /></label>
          <label>BDU price (KES)<input type="number" value={draft.bduPrice} onChange={(e) => set("bduPrice", num(e.target.value))} /></label>
          <label>Confidence
            <select value={draft.confidence} onChange={(e) => set("confidence", e.target.value as DataConfidence)}>
              {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="admin-error">{error}</p>}
        <div className="admin-edit-actions">
          <button className="admin-btn admin-btn-primary" onClick={save} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
          <button className="admin-btn" onClick={() => { setEditing(false); setDraft({ ...battery }); }}>Cancel</button>
        </div>
      </td>
    </tr>
  );
}

// ── Cost book editor ─────────────────────────────────────────────────────────

function blankEvCharger(): EvChargerProduct {
  return {
    id: "",
    brand: "",
    model: "",
    type: "AC",
    ratedKw: 0,
    ports: 1,
    price: 0,
    confidence: "indicative",
    governance: NEW_ITEM_GOVERNANCE,
  };
}

function EvChargerRow({
  charger,
  onSaved,
  onDeleted,
  onDuplicate,
}: {
  charger: EvChargerProduct;
  onSaved: (updated: EvChargerProduct) => void;
  onDeleted: () => void;
  onDuplicate: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EvChargerProduct>({ ...charger });
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save() {
    start(async () => {
      const res = await upsertEvChargerAction(draft, charger.id);
      if (res.error) { setError(res.error); return; }
      setEditing(false);
      onSaved(draft);
    });
  }

  function remove() {
    if (!confirm(`Delete EV charger "${charger.id}"?`)) return;
    start(async () => {
      const res = await deleteEvChargerAction(charger.id);
      if (res.error) { setError(res.error); return; }
      onDeleted();
    });
  }

  const set = (k: keyof EvChargerProduct, v: unknown) =>
    setDraft((d) => ({ ...d, [k]: v }));

  if (!editing) {
    return (
      <tr>
        <td className="admin-cell"><code style={{ fontSize: 11 }}>{charger.id}</code></td>
        <td className="admin-cell">{charger.brand}</td>
        <td className="admin-cell">{charger.model}</td>
        <td className="admin-cell">{charger.type}</td>
        <td className="admin-cell" style={{ textAlign: "right" }}>{charger.ratedKw} kW</td>
        <td className="admin-cell" style={{ textAlign: "right" }}>{fmt(charger.price)}</td>
        <td className="admin-cell">
          <span className={`conf-badge conf-${charger.confidence}`}>{charger.confidence}</span>
        </td>
        <td className="admin-cell">
          <button className="admin-btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="admin-btn" onClick={onDuplicate}>Dup</button>
          <button className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>Del</button>
        </td>
      </tr>
    );
  }

  return (
    <tr className="admin-edit-row">
      <td colSpan={8}>
        <div className="admin-edit-grid">
          <label>ID<input value={draft.id} onChange={(e) => set("id", e.target.value)} /></label>
          <label>Brand<input value={draft.brand} onChange={(e) => set("brand", e.target.value)} /></label>
          <label>Model<input value={draft.model} onChange={(e) => set("model", e.target.value)} /></label>
          <label>Type
            <select value={draft.type} onChange={(e) => set("type", e.target.value as "AC" | "DC")}>
              {["AC", "DC"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Rated Power (kW)<input type="number" step="0.1" value={draft.ratedKw} onChange={(e) => set("ratedKw", num(e.target.value))} /></label>
          <label>Ports<input type="number" value={draft.ports} onChange={(e) => set("ports", num(e.target.value))} /></label>
          <label>Price (KES)<input type="number" value={draft.price} onChange={(e) => set("price", num(e.target.value))} /></label>
          <label>Confidence
            <select value={draft.confidence} onChange={(e) => set("confidence", e.target.value as DataConfidence)}>
              {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="admin-error">{error}</p>}
        <div className="admin-edit-actions">
          <button className="admin-btn admin-btn-primary" onClick={save} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
          <button className="admin-btn" onClick={() => { setEditing(false); setDraft({ ...charger }); }}>Cancel</button>
        </div>
      </td>
    </tr>
  );
}

function CostBookEditor({ costBook }: { costBook: CostBook }) {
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
      <p style={{ fontSize: 13, color: "var(--text-muted, #666)", margin: "0 0 16px" }}>
        These rates apply to every quote the engine produces. Currency, region,
        and source identify the cost book and are not editable here.
      </p>

      <div className="admin-edit-grid">
        {COST_MONEY_FIELDS.map((field) => (
          <label key={field.key}>
            {field.label} <span style={{ fontWeight: 400, opacity: 0.7 }}>({field.per})</span>
            <input
              type="number"
              value={draft[field.key]}
              onChange={(e) => set(field.key, num(e.target.value))}
            />
          </label>
        ))}
        <label>
          Installation <span style={{ fontWeight: 400, opacity: 0.7 }}>(fraction = {pct(draft.installationFrac)})</span>
          <input
            type="number"
            step="0.01"
            value={draft.installationFrac}
            onChange={(e) => set("installationFrac", num(e.target.value))}
          />
        </label>
        <label>
          VAT <span style={{ fontWeight: 400, opacity: 0.7 }}>(fraction = {pct(draft.vatFrac)})</span>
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
        <p style={{ color: "#2f6d55", fontSize: 13, margin: "6px 0 0", fontWeight: 600 }}>
          Saved. New assessments use these rates immediately.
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

// ── New-item blank helpers ────────────────────────────────────────────────────

function blankInverter(): InverterProduct {
  return {
    id: "", brand: "Deye", model: "", architecture: "hybrid", phase: "3P",
    batteryClass: "HV", ratedAcKw: 10, maxPvKwp: 15, mpptCount: 2,
    maxBatteryCurrentA: 50, batteryVoltageMinV: 160, batteryVoltageMaxV: 800,
    maxParallelUnits: 10, efficiencyFrac: 0.98, price: 0, confidence: "indicative",
    governance: NEW_ITEM_GOVERNANCE,
  };
}

function blankPanel(): PanelProduct {
  return {
    id: "", brand: "Jinko", model: "", watts: 580, vmpV: 42.59, vocV: 50.11,
    iscA: 14.37, gammaFracPerC: -0.0029, price: 0, confidence: "indicative",
    governance: NEW_ITEM_GOVERNANCE,
  };
}

function blankBattery(): BatteryProduct {
  return {
    id: "", brand: "Dyness", model: "", batteryClass: "HV", moduleKwh: 5.12,
    moduleVoltageV: 51.2, minModulesPerBank: 3, maxModulesPerBank: 15,
    maxBanks: 8, maxContinuousC: 1, price: 0, bduPrice: 0, confidence: "indicative",
    governance: NEW_ITEM_GOVERNANCE,
  };
}

function BulkPriceBar({
  value,
  onChange,
  onApply,
  pending,
  count,
  filtered,
  noun,
}: {
  value: string;
  onChange: (next: string) => void;
  onApply: () => void;
  pending: boolean;
  count: number;
  filtered: boolean;
  noun: string;
}) {
  return (
    <div className="admin-bulk">
      <label>
        Adjust price of {filtered ? `the ${count} filtered` : `all ${count}`} {noun}
        {count === 1 ? "" : "s"} by
        <input
          type="number"
          step="0.1"
          value={value}
          placeholder="e.g. 8"
          onChange={(e) => onChange(e.target.value)}
        />
        %
      </label>
      <button
        className="admin-btn"
        onClick={onApply}
        disabled={pending || count === 0 || value.trim() === ""}
      >
        {pending ? "Applying..." : "Apply"}
      </button>
    </div>
  );
}

// ── Main editor ──────────────────────────────────────────────────────────────

export function CatalogEditor({ inverters: initInverters, panels: initPanels, batteries: initBatteries, evChargers: initEvChargers, costBook, auditLog, isReadOnly = false }: Props) {
  const [tab, setTab] = useState<Tab>("inverters");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [bulkPct, setBulkPct] = useState("");
  const [bulkPending, startBulk] = useTransition();
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [inverters, setInverters] = useState(initInverters);
  const [panels, setPanels] = useState(initPanels);
  const [batteries, setBatteries] = useState(initBatteries);
  const [evChargers, setEvChargers] = useState(initEvChargers);
  const [addingInverter, setAddingInverter] = useState(false);
  const [addingPanel, setAddingPanel] = useState(false);
  const [addingBattery, setAddingBattery] = useState(false);
  const [addingEvCharger, setAddingEvCharger] = useState(false);
  const [newInv, setNewInv] = useState<InverterProduct>(blankInverter());
  const [newPanel, setNewPanel] = useState<PanelProduct>(blankPanel());
  const [newBattery, setNewBattery] = useState<BatteryProduct>(blankBattery());
  const [newEvCharger, setNewEvCharger] = useState<EvChargerProduct>(blankEvCharger());
  const [pending, start] = useTransition();
  const [addError, setAddError] = useState<string | null>(null);

  function saveNewInverter() {
    if (!newInv.id.trim()) { setAddError("ID is required."); return; }
    const item = { ...newInv };
    start(async () => {
      const res = await upsertInverterAction(item);
      if (res.error) { setAddError(res.error); return; }
      setInverters((prev) => [...prev, item].sort((a, b) => a.id.localeCompare(b.id)));
      setAddingInverter(false);
      setNewInv(blankInverter());
      setAddError(null);
    });
  }

  function saveNewPanel() {
    if (!newPanel.id.trim()) { setAddError("ID is required."); return; }
    const item = { ...newPanel };
    start(async () => {
      const res = await upsertPanelAction(item);
      if (res.error) { setAddError(res.error); return; }
      setPanels((prev) => [...prev, item].sort((a, b) => a.id.localeCompare(b.id)));
      setAddingPanel(false);
      setNewPanel(blankPanel());
      setAddError(null);
    });
  }

  function saveNewBattery() {
    if (!newBattery.id.trim()) { setAddError("ID is required."); return; }
    const item = { ...newBattery };
    start(async () => {
      const res = await upsertBatteryAction(item);
      if (res.error) { setAddError(res.error); return; }
      setBatteries((prev) => [...prev, item].sort((a, b) => a.id.localeCompare(b.id)));
      setAddingBattery(false);
      setNewBattery(blankBattery());
      setAddError(null);
    });
  }

  function saveNewEvCharger() {
    if (!newEvCharger.id.trim()) { setAddError("ID is required."); return; }
    const item = { ...newEvCharger };
    start(async () => {
      const res = await upsertEvChargerAction(item);
      if (res.error) { setAddError(res.error); return; }
      setEvChargers((prev) => [...prev, item].sort((a, b) => a.id.localeCompare(b.id)));
      setAddingEvCharger(false);
      setNewEvCharger(blankEvCharger());
      setAddError(null);
    });
  }

  function duplicateEvCharger(source: EvChargerProduct) {
    setNewEvCharger({ ...source, id: suggestDuplicateId(source.id, evChargers.map((i) => i.id)) });
    setAddingEvCharger(true);
    setAddError(null);
  }

  const shownInverters = inverters.filter((item) =>
    matchesQuery(query, item.id, item.brand, item.model, item.architecture, item.phase, item.ratedAcKw),
  );
  const shownPanels = panels.filter((item) =>
    matchesQuery(query, item.id, item.brand, item.model, item.watts),
  );
  const shownBatteries = batteries.filter((item) =>
    matchesQuery(query, item.id, item.brand, item.model, item.batteryClass, item.moduleKwh),
  );
  const shownEvChargers = evChargers.filter((item) =>
    matchesQuery(query, item.id, item.brand, item.model, item.type, item.ratedKw),
  );

  function duplicateInverter(source: InverterProduct) {
    setNewInv({ ...source, id: suggestDuplicateId(source.id, inverters.map((i) => i.id)) });
    setAddingInverter(true);
    setAddError(null);
  }
  function duplicatePanel(source: PanelProduct) {
    setNewPanel({ ...source, id: suggestDuplicateId(source.id, panels.map((i) => i.id)) });
    setAddingPanel(true);
    setAddError(null);
  }
  function duplicateBattery(source: BatteryProduct) {
    setNewBattery({ ...source, id: suggestDuplicateId(source.id, batteries.map((i) => i.id)) });
    setAddingBattery(true);
    setAddError(null);
  }

  function applyBulkAdjustment(
    entity: "inverter" | "panel" | "battery",
    shown: { id: string }[],
  ) {
    const pct = Number(bulkPct);
    setBulkError(null);
    setBulkNotice(null);
    if (!Number.isFinite(pct) || pct === 0) {
      setBulkError("Enter a percentage change, for example 8 or -5.");
      return;
    }
    const scope = query.trim() ? `the ${shown.length} filtered` : `all ${shown.length}`;
    if (!confirm(`Change ${scope} ${entity} price${shown.length === 1 ? "" : "s"} by ${pct > 0 ? "+" : ""}${pct}%?\n\nThis affects all new assessments immediately.`)) {
      return;
    }
    startBulk(async () => {
      const res = await adjustPricesAction(entity, shown.map((item) => item.id), pct);
      if (res.error) { setBulkError(res.error); return; }
      setBulkPct("");
      setBulkNotice(`Adjusted ${res.adjusted} ${entity} price${res.adjusted === 1 ? "" : "s"} by ${pct > 0 ? "+" : ""}${pct}%. Reload to see the new figures.`);
    });
  }

  async function importCatalog(file: File) {
    setImporting(true);
    setImportNotice(null);
    setExportError(null);
    try {
      const text = await file.text();
      const res = await importCatalogAction(text);
      if (res.error || !res.applied) {
        setExportError(res.error ?? "Import failed.");
        return;
      }
      const a = res.applied;
      setImportNotice(
        `Imported ${a.inverters} inverters, ${a.panels} panels, ${a.batteries} batteries` +
          (a.fromVersion ? ` from ${a.fromVersion}` : "") +
          `. Reload to see the restored catalog.`,
      );
    } finally {
      setImporting(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function exportCatalog() {
    setExporting(true);
    setExportError(null);
    try {
      const res = await exportCatalogAction();
      if (res.error || !res.json) {
        setExportError(res.error ?? "Export failed.");
        return;
      }
      const url = URL.createObjectURL(
        new Blob([res.json], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = res.filename ?? "sizing-catalog.json";
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  const setInv = (k: keyof InverterProduct, v: unknown) =>
    setNewInv((d) => ({ ...d, [k]: v }));
  const setPnl = (k: keyof PanelProduct, v: unknown) =>
    setNewPanel((d) => ({ ...d, [k]: v }));
  const setBatt = (k: keyof BatteryProduct, v: unknown) =>
    setNewBattery((d) => ({ ...d, [k]: v }));

  return (
    <div className="admin-editor">
      <style>{`
        .admin-editor { font-size: 14px; }
        .admin-tabs { display: flex; gap: 4px; margin-bottom: 20px; border-bottom: 1px solid var(--line, #ddd); }
        .admin-tab { padding: 8px 20px; border: none; background: none; cursor: pointer; border-bottom: 3px solid transparent; font-weight: 600; font-size: 14px; color: var(--text-muted, #666); }
        .admin-tab.active { border-bottom-color: var(--accent, #2a7a50); color: var(--accent, #2a7a50); }
        .admin-table-wrap { overflow-x: auto; }
        table { width: 100%; border-collapse: collapse; }
        .admin-cell { padding: 8px 10px; border-bottom: 1px solid var(--line, #eee); white-space: nowrap; }
        th.admin-cell { background: var(--surface-2, #f5f5f5); font-weight: 600; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; }
        .admin-edit-row td { background: var(--surface-2, #f9f9f9); padding: 16px; }
        .admin-edit-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; }
        .admin-edit-grid label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; }
        .admin-edit-grid input, .admin-edit-grid select { padding: 5px 8px; border: 1px solid var(--line, #ccc); border-radius: 4px; font-size: 13px; background: var(--surface, #fff); color: var(--text, #111); }
        .admin-edit-actions { margin-top: 12px; display: flex; gap: 8px; }
        .admin-btn { padding: 5px 12px; border-radius: 4px; border: 1px solid var(--line, #ccc); cursor: pointer; font-size: 13px; background: var(--surface, #fff); color: var(--text, #111); }
        .admin-btn:disabled { opacity: .5; cursor: default; }
        .admin-btn-primary { background: var(--accent, #2a7a50); color: #fff; border-color: transparent; font-weight: 600; }
        .admin-btn-danger { color: #c0392b; border-color: #c0392b; }
        .conf-badge { padding: 2px 7px; border-radius: 10px; font-size: 11px; font-weight: 600; }
        .conf-confirmed { background: #d4edda; color: #155724; }
        .conf-indicative { background: #fff3cd; color: #856404; }
        .conf-estimated { background: #f8d7da; color: #721c24; }
        .admin-error { color: #c0392b; font-size: 13px; margin: 6px 0 0; }
        .admin-add-bar { margin-bottom: 12px; }
        .admin-search { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
        .admin-search input { flex: 1 1 280px; max-width: 420px; padding: 6px 10px; border: 1px solid var(--line, #ccc); border-radius: 6px; font-size: 13px; background: var(--surface, #fff); color: var(--text, #111); }
        .admin-bulk { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; padding: 8px 10px; border: 1px dashed var(--line, #ddd); border-radius: 6px; }
        .admin-bulk label { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; }
        .admin-bulk input { width: 90px; padding: 5px 8px; border: 1px solid var(--line, #ccc); border-radius: 6px; font-size: 13px; background: var(--surface, #fff); color: var(--text, #111); }
        .admin-search-count { font-size: 12px; color: var(--text-muted, #666); font-variant-numeric: tabular-nums; }
        .admin-section-title { font-size: 13px; font-weight: 700; color: var(--text-muted, #666); margin: 0 0 4px; }
      `}</style>

      <div className="admin-tabs">
        <button className={`admin-tab${tab === "inverters" ? " active" : ""}`} onClick={() => setTab("inverters")}>
          Inverters ({inverters.length})
        </button>
        <button className={`admin-tab${tab === "panels" ? " active" : ""}`} onClick={() => setTab("panels")}>
          Panels ({panels.length})
        </button>
        <button className={`admin-tab${tab === "batteries" ? " active" : ""}`} onClick={() => setTab("batteries")}>
          Batteries ({batteries.length})
        </button>
        <button className={`admin-tab${tab === "ev-chargers" ? " active" : ""}`} onClick={() => setTab("ev-chargers")}>
          EV Chargers ({evChargers.length})
        </button>
        <button className={`admin-tab${tab === "costs" ? " active" : ""}`} onClick={() => setTab("costs")}>
          Costs
        </button>
        <button className={`admin-tab${tab === "history" ? " active" : ""}`} onClick={() => setTab("history")}>
          History ({auditLog.length})
        </button>
        <span style={{ marginLeft: "auto", alignSelf: "center", paddingBottom: 6, display: "flex", gap: 6, alignItems: "center" }}>
          <button className="admin-btn" style={{ color: "#a52d2d", borderColor: "#eec8c8", background: "#fef8f8" }} onClick={async () => { if (confirm("Reset your catalog back to system defaults?\n\nThis will permanently delete all custom product pricing and cost rates for your organization. You cannot undo this action.")) { setExportError(null); start(async () => { const res = await resetCatalogAction(); if (res.error) { setExportError(res.error); return; } window.location.reload(); }); } }} disabled={pending}>
            Reset to System Defaults
          </button>
          <span style={{ color: "var(--line)", margin: "0 4px" }}>|</span>
          <button className="admin-btn" onClick={exportCatalog} disabled={exporting || importing}>
            {exporting ? "Exporting..." : "Export JSON"}
          </button>
          <button
            className="admin-btn"
            disabled={exporting || importing}
            onClick={() => fileInput.current?.click()}
          >
            {importing ? "Importing..." : "Import JSON"}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const ok = confirm(
                `Replace every product, cable, and cost rate in the live catalog with the contents of "${file.name}"?\n\n` +
                  "This affects all new assessments immediately. Export a snapshot first if you have not already.",
              );
              if (ok) void importCatalog(file);
              else e.target.value = "";
            }}
          />
        </span>
      </div>

      {exportError && <p className="admin-error">{exportError}</p>}
      {bulkError && <p className="admin-error">{bulkError}</p>}
      {bulkNotice && (
        <p style={{ color: "#2f6d55", fontSize: 13, fontWeight: 600, margin: "0 0 10px" }}>
          {bulkNotice}
        </p>
      )}
      {importNotice && (
        <p style={{ color: "#2f6d55", fontSize: 13, fontWeight: 600, margin: "0 0 10px" }}>
          {importNotice}
        </p>
      )}

      {tab === "inverters" && (
        <>
          <div className="admin-add-bar">
            <button className="admin-btn admin-btn-primary" onClick={() => { setAddingInverter(true); setAddError(null); }}>+ Add Inverter</button>
          </div>
          <SearchBox
            value={query}
            onChange={setQuery}
            shown={shownInverters.length}
            total={inverters.length}
            placeholder="Filter by id, brand, model, kW, phase"
          />
          <BulkPriceBar
            value={bulkPct}
            onChange={setBulkPct}
            onApply={() => applyBulkAdjustment("inverter", shownInverters)}
            pending={bulkPending}
            count={shownInverters.length}
            filtered={query.trim().length > 0}
            noun="inverter"
          />
          {addingInverter && (
            <div style={{ background: "var(--surface-2, #f9f9f9)", padding: 16, borderRadius: 8, marginBottom: 16, border: "1px solid var(--line, #ddd)" }}>
              <p className="admin-section-title">New Inverter</p>
              <div className="admin-edit-grid">
                <label>ID<input placeholder="e.g. deye-hv-75" value={newInv.id} onChange={(e) => setInv("id", e.target.value)} /></label>
                <label>Brand<select value={newInv.brand} onChange={(e) => setInv("brand", e.target.value)}>{BRANDS.map((b) => <option key={b}>{b}</option>)}</select></label>
                <label>Model<input value={newInv.model} onChange={(e) => setInv("model", e.target.value)} /></label>
                <label>Architecture<select value={newInv.architecture} onChange={(e) => setInv("architecture", e.target.value as Architecture)}>{ARCH_OPTIONS.map((a) => <option key={a}>{a}</option>)}</select></label>
                <label>Phase<select value={newInv.phase} onChange={(e) => setInv("phase", e.target.value as Phase)}>{PHASE_OPTIONS.map((p) => <option key={p}>{p}</option>)}</select></label>
                <label>Battery class<select value={newInv.batteryClass} onChange={(e) => setInv("batteryClass", e.target.value as BatteryClass)}>{BATT_CLASS_OPTIONS.map((b) => <option key={b}>{b}</option>)}</select></label>
                <label>Rated AC kW<input type="number" value={newInv.ratedAcKw} onChange={(e) => setInv("ratedAcKw", num(e.target.value))} /></label>
                <label>Max PV kWp<input type="number" value={newInv.maxPvKwp} onChange={(e) => setInv("maxPvKwp", num(e.target.value))} /></label>
                <label>MPPTs<input type="number" value={newInv.mpptCount} onChange={(e) => setInv("mpptCount", num(e.target.value))} /></label>
                <label>Max parallel<input type="number" value={newInv.maxParallelUnits} onChange={(e) => setInv("maxParallelUnits", num(e.target.value))} /></label>
                <label>Max batt A<input type="number" value={newInv.maxBatteryCurrentA} onChange={(e) => setInv("maxBatteryCurrentA", num(e.target.value))} /></label>
                <label>Batt V min<input type="number" value={newInv.batteryVoltageMinV ?? ""} onChange={(e) => setInv("batteryVoltageMinV", e.target.value ? num(e.target.value) : null)} /></label>
                <label>Batt V max<input type="number" value={newInv.batteryVoltageMaxV ?? ""} onChange={(e) => setInv("batteryVoltageMaxV", e.target.value ? num(e.target.value) : null)} /></label>
                <label>Efficiency<input type="number" step="0.001" value={newInv.efficiencyFrac} onChange={(e) => setInv("efficiencyFrac", num(e.target.value))} /></label>
                <label>Price (KES)<input type="number" value={newInv.price} onChange={(e) => setInv("price", num(e.target.value))} /></label>
                <label>Confidence<select value={newInv.confidence} onChange={(e) => setInv("confidence", e.target.value as DataConfidence)}>{CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}</select></label>
              </div>
              {addError && <p className="admin-error">{addError}</p>}
              <div className="admin-edit-actions">
                <button className="admin-btn admin-btn-primary" onClick={saveNewInverter} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
                <button className="admin-btn" onClick={() => { setAddingInverter(false); setAddError(null); }}>Cancel</button>
              </div>
            </div>
          )}
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  {["ID", "Brand", "Model", "Arch", "Phase", "AC kW", "Price (KES)", "Confidence", ""].map((h) => (
                    <th key={h} className="admin-cell" style={{ textAlign: h === "AC kW" || h === "Price (KES)" ? "right" : "left" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shownInverters.map((inv) => (
                  <InverterRow
                    key={inv.id}
                    inv={inv}
                    onSaved={(updated) => setInverters((p) => p.map((i) => i.id === inv.id ? updated : i).sort((a, b) => a.id.localeCompare(b.id)))}
                    onDeleted={() => setInverters((p) => p.filter((i) => i.id !== inv.id))}
                    onDuplicate={() => duplicateInverter(inv)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "panels" && (
        <>
          <div className="admin-add-bar">
            <button className="admin-btn admin-btn-primary" onClick={() => { setAddingPanel(true); setAddError(null); }}>+ Add Panel</button>
          </div>
          <SearchBox
            value={query}
            onChange={setQuery}
            shown={shownPanels.length}
            total={panels.length}
            placeholder="Filter by id, brand, model, watts"
          />
          <BulkPriceBar
            value={bulkPct}
            onChange={setBulkPct}
            onApply={() => applyBulkAdjustment("panel", shownPanels)}
            pending={bulkPending}
            count={shownPanels.length}
            filtered={query.trim().length > 0}
            noun="panel"
          />
          {addingPanel && (
            <div style={{ background: "var(--surface-2, #f9f9f9)", padding: 16, borderRadius: 8, marginBottom: 16, border: "1px solid var(--line, #ddd)" }}>
              <p className="admin-section-title">New Panel</p>
              <div className="admin-edit-grid">
                <label>ID<input placeholder="e.g. jinko-650" value={newPanel.id} onChange={(e) => setPnl("id", e.target.value)} /></label>
                <label>Brand<input value={newPanel.brand} onChange={(e) => setPnl("brand", e.target.value)} /></label>
                <label>Model<input value={newPanel.model} onChange={(e) => setPnl("model", e.target.value)} /></label>
                <label>Watts<input type="number" value={newPanel.watts} onChange={(e) => setPnl("watts", num(e.target.value))} /></label>
                <label>Vmp (V)<input type="number" step="0.01" value={newPanel.vmpV} onChange={(e) => setPnl("vmpV", num(e.target.value))} /></label>
                <label>Voc (V)<input type="number" step="0.01" value={newPanel.vocV} onChange={(e) => setPnl("vocV", num(e.target.value))} /></label>
                <label>Isc (A)<input type="number" step="0.01" value={newPanel.iscA} onChange={(e) => setPnl("iscA", num(e.target.value))} /></label>
                <label>Gamma (%/C)<input type="number" step="0.0001" value={newPanel.gammaFracPerC} onChange={(e) => setPnl("gammaFracPerC", num(e.target.value))} /></label>
                <label>Price (KES)<input type="number" value={newPanel.price} onChange={(e) => setPnl("price", num(e.target.value))} /></label>
                <label>Confidence<select value={newPanel.confidence} onChange={(e) => setPnl("confidence", e.target.value as DataConfidence)}>{CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}</select></label>
              </div>
              {addError && <p className="admin-error">{addError}</p>}
              <div className="admin-edit-actions">
                <button className="admin-btn admin-btn-primary" onClick={saveNewPanel} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
                <button className="admin-btn" onClick={() => { setAddingPanel(false); setAddError(null); }}>Cancel</button>
              </div>
            </div>
          )}
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  {["ID", "Brand", "Model", "Watts", "Price (KES)", "Confidence", ""].map((h) => (
                    <th key={h} className="admin-cell" style={{ textAlign: h === "Watts" || h === "Price (KES)" ? "right" : "left" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shownPanels.map((p) => (
                  <PanelRow
                    key={p.id}
                    panel={p}
                    onSaved={(updated) => setPanels((prev) => prev.map((x) => x.id === p.id ? updated : x).sort((a, b) => a.id.localeCompare(b.id)))}
                    onDeleted={() => setPanels((prev) => prev.filter((x) => x.id !== p.id))}
                    onDuplicate={() => duplicatePanel(p)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "batteries" && (
        <>
          <div className="admin-add-bar">
            <button className="admin-btn admin-btn-primary" onClick={() => { setAddingBattery(true); setAddError(null); }}>+ Add Battery</button>
          </div>
          <SearchBox
            value={query}
            onChange={setQuery}
            shown={shownBatteries.length}
            total={batteries.length}
            placeholder="Filter by id, brand, model, class, kWh"
          />
          <BulkPriceBar
            value={bulkPct}
            onChange={setBulkPct}
            onApply={() => applyBulkAdjustment("battery", shownBatteries)}
            pending={bulkPending}
            count={shownBatteries.length}
            filtered={query.trim().length > 0}
            noun="battery"
          />
          {addingBattery && (
            <div style={{ background: "var(--surface-2, #f9f9f9)", padding: 16, borderRadius: 8, marginBottom: 16, border: "1px solid var(--line, #ddd)" }}>
              <p className="admin-section-title">New Battery</p>
              <div className="admin-edit-grid">
                <label>ID<input placeholder="e.g. dyness-stack100-v2" value={newBattery.id} onChange={(e) => setBatt("id", e.target.value)} /></label>
                <label>Brand<input value={newBattery.brand} onChange={(e) => setBatt("brand", e.target.value)} /></label>
                <label>Model<input value={newBattery.model} onChange={(e) => setBatt("model", e.target.value)} /></label>
                <label>Class<select value={newBattery.batteryClass} onChange={(e) => setBatt("batteryClass", e.target.value as "LV" | "HV")}>{["LV", "HV"].map((c) => <option key={c}>{c}</option>)}</select></label>
                <label>Module kWh<input type="number" step="0.01" value={newBattery.moduleKwh} onChange={(e) => setBatt("moduleKwh", num(e.target.value))} /></label>
                <label>Module V<input type="number" step="0.1" value={newBattery.moduleVoltageV} onChange={(e) => setBatt("moduleVoltageV", num(e.target.value))} /></label>
                <label>Min mod/bank<input type="number" value={newBattery.minModulesPerBank} onChange={(e) => setBatt("minModulesPerBank", num(e.target.value))} /></label>
                <label>Max mod/bank<input type="number" value={newBattery.maxModulesPerBank} onChange={(e) => setBatt("maxModulesPerBank", num(e.target.value))} /></label>
                <label>Max banks<input type="number" value={newBattery.maxBanks} onChange={(e) => setBatt("maxBanks", num(e.target.value))} /></label>
                <label>Max cont C<input type="number" step="0.1" value={newBattery.maxContinuousC} onChange={(e) => setBatt("maxContinuousC", num(e.target.value))} /></label>
                <label>Price (KES)<input type="number" value={newBattery.price} onChange={(e) => setBatt("price", num(e.target.value))} /></label>
                <label>BDU price (KES)<input type="number" value={newBattery.bduPrice} onChange={(e) => setBatt("bduPrice", num(e.target.value))} /></label>
                <label>Confidence<select value={newBattery.confidence} onChange={(e) => setBatt("confidence", e.target.value as DataConfidence)}>{CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}</select></label>
              </div>
              {addError && <p className="admin-error">{addError}</p>}
              <div className="admin-edit-actions">
                <button className="admin-btn admin-btn-primary" onClick={saveNewBattery} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
                <button className="admin-btn" onClick={() => { setAddingBattery(false); setAddError(null); }}>Cancel</button>
              </div>
            </div>
          )}
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  {["ID", "Brand", "Model", "Class", "kWh/module", "Price (KES)", "Confidence", ""].map((h) => (
                    <th key={h} className="admin-cell" style={{ textAlign: h === "kWh/module" || h === "Price (KES)" ? "right" : "left" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shownBatteries.map((b) => (
                  <BatteryRow
                    key={b.id}
                    battery={b}
                    onSaved={(updated) => setBatteries((prev) => prev.map((x) => x.id === b.id ? updated : x).sort((a, b) => a.id.localeCompare(b.id)))}
                    onDeleted={() => setBatteries((prev) => prev.filter((x) => x.id !== b.id))}
                    onDuplicate={() => duplicateBattery(b)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "ev-chargers" && (
        <>
          <div className="admin-add-bar">
            {!addingEvCharger && (
              <button className="admin-btn admin-btn-primary" onClick={() => setAddingEvCharger(true)}>Add EV charger</button>
            )}
          </div>
          {addingEvCharger && (
            <div style={{ background: "var(--surface-2, #f9f9f9)", padding: 16, marginBottom: 16, borderRadius: 6, border: "1px solid var(--line, #eee)" }}>
              <h3 className="admin-section-title">New EV Charger</h3>
              <div className="admin-edit-grid">
                <label>ID<input value={newEvCharger.id} onChange={(e) => setNewEvCharger((d) => ({ ...d, id: e.target.value }))} /></label>
                <label>Brand<input value={newEvCharger.brand} onChange={(e) => setNewEvCharger((d) => ({ ...d, brand: e.target.value }))} /></label>
                <label>Model<input value={newEvCharger.model} onChange={(e) => setNewEvCharger((d) => ({ ...d, model: e.target.value }))} /></label>
                <label>Type
                  <select value={newEvCharger.type} onChange={(e) => setNewEvCharger((d) => ({ ...d, type: e.target.value as "AC" | "DC" }))}>
                    {["AC", "DC"].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label>Rated Power (kW)<input type="number" step="0.1" value={newEvCharger.ratedKw} onChange={(e) => setNewEvCharger((d) => ({ ...d, ratedKw: num(e.target.value) }))} /></label>
                <label>Ports<input type="number" value={newEvCharger.ports} onChange={(e) => setNewEvCharger((d) => ({ ...d, ports: num(e.target.value) }))} /></label>
                <label>Price (KES)<input type="number" value={newEvCharger.price} onChange={(e) => setNewEvCharger((d) => ({ ...d, price: num(e.target.value) }))} /></label>
                <label>Confidence
                  <select value={newEvCharger.confidence} onChange={(e) => setNewEvCharger((d) => ({ ...d, confidence: e.target.value as DataConfidence }))}>
                    {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
              </div>
              {addError && <p className="admin-error">{addError}</p>}
              <div className="admin-edit-actions">
                <button className="admin-btn admin-btn-primary" onClick={saveNewEvCharger} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
                <button className="admin-btn" onClick={() => { setAddingEvCharger(false); setAddError(null); }}>Cancel</button>
              </div>
            </div>
          )}
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  {["ID", "Brand", "Model", "Type", "Rated Power", "Price (KES)", "Confidence", ""].map((h) => (
                    <th key={h} className="admin-cell" style={{ textAlign: h === "Rated Power" || h === "Price (KES)" ? "right" : "left" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shownEvChargers.map((c) => (
                  <EvChargerRow
                    key={c.id}
                    charger={c}
                    onSaved={(updated) => setEvChargers((prev) => prev.map((x) => x.id === c.id ? updated : x).sort((a, b) => a.id.localeCompare(b.id)))}
                    onDeleted={() => setEvChargers((prev) => prev.filter((x) => x.id !== c.id))}
                    onDuplicate={() => duplicateEvCharger(c)}
                  />
                ))}
                {shownEvChargers.length === 0 && (
                  <tr>
                    <td className="admin-cell" colSpan={8} style={{ textAlign: "center", color: "#888", padding: "20px" }}>No EV chargers found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "costs" && <CostBookEditor costBook={costBook} />}

      {tab === "history" && (
        <div className="admin-table-wrap">
          {auditLog.length === 0 ? (
            <p style={{ fontSize: 13, color: "var(--text-muted, #666)" }}>
              No edits have been recorded for this catalog row yet.
            </p>
          ) : (
            <table>
              <thead>
                <tr>
                  {["When", "Who", "Action", "Type", "Item", "Detail"].map((h) => (
                    <th key={h} className="admin-cell" style={{ textAlign: "left" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {auditLog.map((row, index) => (
                  <tr key={`${row.at}-${row.entityId}-${index}`}>
                    <td className="admin-cell">{new Date(row.at).toLocaleString()}</td>
                    <td className="admin-cell">{row.actor}</td>
                    <td className="admin-cell">{row.action}</td>
                    <td className="admin-cell">{row.entity}</td>
                    <td className="admin-cell"><code style={{ fontSize: 11 }}>{row.entityId}</code></td>
                    <td className="admin-cell">{row.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
