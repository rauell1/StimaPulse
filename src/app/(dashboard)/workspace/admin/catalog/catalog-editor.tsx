"use client";

import { useRef, useState, useTransition } from "react";
import {
  upsertInverterAction,
  upsertPanelAction,
  upsertBatteryAction,
  exportCatalogAction,
  importCatalogAction,
  adjustPricesAction,
  resetCatalogAction,
  upsertEvChargerAction,
} from "./actions";
import { matchesQuery } from "./matches-query";
import { suggestDuplicateId } from "./duplicate-id";
import type {
  InverterProduct,
  PanelProduct,
  BatteryProduct,
  EvChargerProduct,
  CatalogAuditEntry,
  CostBook,
} from "@/domain/sizing/catalog";
import { BulkPriceBar, SearchBox, blankBattery, blankEvCharger, blankInverter, blankPanel } from "./catalog-editor-controls";
import { BatteryFields, EvChargerFields, InverterFields, PanelFields } from "./catalog-fields";
import { BatteryRow, EvChargerRow, InverterRow, PanelRow } from "./catalog-rows";
import { CostBookEditor } from "./cost-book-editor";
import "./catalog-editor.css";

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

export function CatalogEditor({ inverters: initInverters, panels: initPanels, batteries: initBatteries, evChargers: initEvChargers, costBook, auditLog }: Props) {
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
    if (!confirm(`Change ${scope} ${entity} price${shown.length === 1 ? "" : "s"} by ${pct > 0 ? "+" : ""}${pct}%?\n\nThis affects all full assessments immediately.`)) {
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
  const setEv = (k: keyof EvChargerProduct, v: unknown) =>
    setNewEvCharger((d) => ({ ...d, [k]: v }));

  return (
    <div className="admin-editor">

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
        <span className="admin-tab-tools">
          <button className="admin-btn admin-btn-reset" onClick={async () => { if (confirm("Reset your catalog back to system defaults?\n\nThis will permanently delete all custom product pricing and cost rates for your organization. You cannot undo this action.")) { setExportError(null); start(async () => { const res = await resetCatalogAction(); if (res.error) { setExportError(res.error); return; } window.location.reload(); }); } }} disabled={pending}>
            Reset to System Defaults
          </button>
          <span className="admin-tab-divider" aria-hidden="true">|</span>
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
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const ok = confirm(
                `Replace every product, cable, and cost rate in the live catalog with the contents of "${file.name}"?\n\n` +
                  "This affects all full assessments immediately. Export a snapshot first if you have not already.",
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
        <p className="admin-ok">
          {bulkNotice}
        </p>
      )}
      {importNotice && (
        <p className="admin-ok">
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
            placeholder="Search brand, model, kW or phase"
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
            <div className="admin-new-item">
              <p className="admin-section-title">New Inverter</p>
              <InverterFields value={newInv} set={setInv} idPlaceholder="e.g. deye-hv-75" />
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
                    <th key={h} className={h === "AC kW" || h === "Price (KES)" ? "admin-cell is-num" : "admin-cell"}>{h}</th>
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
            placeholder="Search brand, model or watts"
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
            <div className="admin-new-item">
              <p className="admin-section-title">New Panel</p>
              <PanelFields value={newPanel} set={setPnl} idPlaceholder="e.g. jinko-650" />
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
                    <th key={h} className={h === "Watts" || h === "Price (KES)" ? "admin-cell is-num" : "admin-cell"}>{h}</th>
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
            placeholder="Search brand, model, class or kWh"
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
            <div className="admin-new-item">
              <p className="admin-section-title">New Battery</p>
              <BatteryFields value={newBattery} set={setBatt} idPlaceholder="e.g. dyness-stack100-v2" />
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
                    <th key={h} className={h === "kWh/module" || h === "Price (KES)" ? "admin-cell is-num" : "admin-cell"}>{h}</th>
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
            <div className="admin-new-item">
              <h3 className="admin-section-title">New EV Charger</h3>
              <EvChargerFields value={newEvCharger} set={setEv} />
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
                    <th key={h} className={h === "Rated Power" || h === "Price (KES)" ? "admin-cell is-num" : "admin-cell"}>{h}</th>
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
                    <td className="admin-cell admin-cell-empty" colSpan={8}>No EV chargers found.</td>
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
            <p className="admin-hint">
              No edits have been recorded for this catalog row yet.
            </p>
          ) : (
            <table>
              <thead>
                <tr>
                  {["When", "Who", "Action", "Type", "Item", "Detail"].map((h) => (
                    <th key={h} className="admin-cell">{h}</th>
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
                    <td className="admin-cell"><code>{row.entityId}</code></td>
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
