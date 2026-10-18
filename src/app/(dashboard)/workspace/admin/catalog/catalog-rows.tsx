"use client";

import { useState, useTransition } from "react";
import type { BatteryProduct, EvChargerProduct, InverterProduct, PanelProduct } from "@/domain/sizing/catalog";
import { deleteBatteryAction, deleteEvChargerAction, deleteInverterAction, deletePanelAction, upsertBatteryAction, upsertEvChargerAction, upsertInverterAction, upsertPanelAction } from "./actions";
import { BatteryFields, EvChargerFields, InverterFields, PanelFields } from "./catalog-fields";
import { fmt } from "./catalog-shared";

/** Table rows of the catalog editor: a read-only row that turns into an inline editor. */

// ── Inverter editor ──────────────────────────────────────────────────────────

export function InverterRow({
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
        <td className="admin-cell"><code>{inv.id}</code></td>
        <td className="admin-cell">{inv.brand}</td>
        <td className="admin-cell">{inv.model}</td>
        <td className="admin-cell">{inv.architecture}</td>
        <td className="admin-cell">{inv.phase}</td>
        <td className="admin-cell admin-num">{inv.ratedAcKw} kW</td>
        <td className="admin-cell admin-num">{fmt(inv.price)}</td>
        <td className="admin-cell">
          <span className={`conf-badge conf-${inv.confidence}`}>{inv.confidence}</span>
        </td>
        <td className="admin-cell">
          <button className="admin-btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="admin-btn" onClick={onDuplicate}>Duplicate</button>
          <button className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>Delete</button>
        </td>
      </tr>
    );
  }

  const set = (k: keyof InverterProduct, v: unknown) =>
    setDraft((d) => ({ ...d, [k]: v }));

  return (
    <tr className="admin-edit-row">
      <td colSpan={9}>
        <InverterFields value={draft} set={set} />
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

export function PanelRow({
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
        <td className="admin-cell"><code>{panel.id}</code></td>
        <td className="admin-cell">{panel.brand}</td>
        <td className="admin-cell">{panel.model}</td>
        <td className="admin-cell admin-num">{panel.watts} W</td>
        <td className="admin-cell admin-num">{fmt(panel.price)}</td>
        <td className="admin-cell">
          <span className={`conf-badge conf-${panel.confidence}`}>{panel.confidence}</span>
        </td>
        <td className="admin-cell">
          <button className="admin-btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="admin-btn" onClick={onDuplicate}>Duplicate</button>
          <button className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>Delete</button>
        </td>
      </tr>
    );
  }

  return (
    <tr className="admin-edit-row">
      <td colSpan={7}>
        <PanelFields value={draft} set={set} />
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

export function BatteryRow({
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
        <td className="admin-cell"><code>{battery.id}</code></td>
        <td className="admin-cell">{battery.brand}</td>
        <td className="admin-cell">{battery.model}</td>
        <td className="admin-cell">{battery.batteryClass}</td>
        <td className="admin-cell admin-num">{battery.moduleKwh} kWh</td>
        <td className="admin-cell admin-num">{fmt(battery.price)}</td>
        <td className="admin-cell">
          <span className={`conf-badge conf-${battery.confidence}`}>{battery.confidence}</span>
        </td>
        <td className="admin-cell">
          <button className="admin-btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="admin-btn" onClick={onDuplicate}>Duplicate</button>
          <button className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>Delete</button>
        </td>
      </tr>
    );
  }

  return (
    <tr className="admin-edit-row">
      <td colSpan={8}>
        <BatteryFields value={draft} set={set} />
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

export function EvChargerRow({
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
        <td className="admin-cell"><code>{charger.id}</code></td>
        <td className="admin-cell">{charger.brand}</td>
        <td className="admin-cell">{charger.model}</td>
        <td className="admin-cell">{charger.type}</td>
        <td className="admin-cell admin-num">{charger.ratedKw} kW</td>
        <td className="admin-cell admin-num">{fmt(charger.price)}</td>
        <td className="admin-cell">
          <span className={`conf-badge conf-${charger.confidence}`}>{charger.confidence}</span>
        </td>
        <td className="admin-cell">
          <button className="admin-btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="admin-btn" onClick={onDuplicate}>Duplicate</button>
          <button className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>Delete</button>
        </td>
      </tr>
    );
  }

  return (
    <tr className="admin-edit-row">
      <td colSpan={8}>
        <EvChargerFields value={draft} set={set} />
        {error && <p className="admin-error">{error}</p>}
        <div className="admin-edit-actions">
          <button className="admin-btn admin-btn-primary" onClick={save} disabled={pending}>{pending ? "Saving..." : "Save"}</button>
          <button className="admin-btn" onClick={() => { setEditing(false); setDraft({ ...charger }); }}>Cancel</button>
        </div>
      </td>
    </tr>
  );
}
