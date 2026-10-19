import type { Architecture, BatteryClass, BatteryProduct, DataConfidence, EvChargerProduct, InverterProduct, PanelProduct, Phase } from "@/domain/sizing/catalog";
import { ARCH_OPTIONS, BATT_CLASS_OPTIONS, BRANDS, CONFIDENCE_OPTIONS, PHASE_OPTIONS, num } from "./catalog-shared";

/** The editable fields of each catalog product, shared by the add form and the row editor. */

export function InverterFields({ value, set, idPlaceholder }: { value: InverterProduct; set: (key: keyof InverterProduct, value: unknown) => void; idPlaceholder?: string }) {
  return (
    <div className="admin-edit-grid">
      <label>ID<input placeholder={idPlaceholder} value={value.id} onChange={(e) => set("id", e.target.value)} /></label>
      <label>Brand
        <select value={value.brand} onChange={(e) => set("brand", e.target.value)}>
          {BRANDS.map((b) => <option key={b}>{b}</option>)}
        </select>
      </label>
      <label>Model<input value={value.model} onChange={(e) => set("model", e.target.value)} /></label>
      <label>Architecture
        <select value={value.architecture} onChange={(e) => set("architecture", e.target.value as Architecture)}>
          {ARCH_OPTIONS.map((a) => <option key={a}>{a}</option>)}
        </select>
      </label>
      <label>Phase
        <select value={value.phase} onChange={(e) => set("phase", e.target.value as Phase)}>
          {PHASE_OPTIONS.map((p) => <option key={p}>{p}</option>)}
        </select>
      </label>
      <label>Battery class
        <select value={value.batteryClass} onChange={(e) => set("batteryClass", e.target.value as BatteryClass)}>
          {BATT_CLASS_OPTIONS.map((b) => <option key={b}>{b}</option>)}
        </select>
      </label>
      <label>Rated AC kW<input type="number" value={value.ratedAcKw} onChange={(e) => set("ratedAcKw", num(e.target.value))} /></label>
      <label>Max PV kWp<input type="number" value={value.maxPvKwp} onChange={(e) => set("maxPvKwp", num(e.target.value))} /></label>
      <label>MPPTs<input type="number" value={value.mpptCount} onChange={(e) => set("mpptCount", num(e.target.value))} /></label>
      <label>Max parallel units<input type="number" value={value.maxParallelUnits} onChange={(e) => set("maxParallelUnits", num(e.target.value))} /></label>
      <label>Max batt A<input type="number" value={value.maxBatteryCurrentA} onChange={(e) => set("maxBatteryCurrentA", num(e.target.value))} /></label>
      <label>Batt V min<input type="number" value={value.batteryVoltageMinV ?? ""} onChange={(e) => set("batteryVoltageMinV", e.target.value ? num(e.target.value) : null)} /></label>
      <label>Batt V max<input type="number" value={value.batteryVoltageMaxV ?? ""} onChange={(e) => set("batteryVoltageMaxV", e.target.value ? num(e.target.value) : null)} /></label>
      <label>Efficiency<input type="number" step="0.001" value={value.efficiencyFrac} onChange={(e) => set("efficiencyFrac", num(e.target.value))} /></label>
      <label>Price (KES)<input type="number" value={value.price} onChange={(e) => set("price", num(e.target.value))} /></label>
      <label>Confidence
        <select value={value.confidence} onChange={(e) => set("confidence", e.target.value as DataConfidence)}>
          {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
    </div>
  );
}

export function PanelFields({ value, set, idPlaceholder }: { value: PanelProduct; set: (key: keyof PanelProduct, value: unknown) => void; idPlaceholder?: string }) {
  return (
    <div className="admin-edit-grid">
      <label>ID<input placeholder={idPlaceholder} value={value.id} onChange={(e) => set("id", e.target.value)} /></label>
      <label>Brand<input value={value.brand} onChange={(e) => set("brand", e.target.value)} /></label>
      <label>Model<input value={value.model} onChange={(e) => set("model", e.target.value)} /></label>
      <label>Watts<input type="number" value={value.watts} onChange={(e) => set("watts", num(e.target.value))} /></label>
      <label>Vmp (V)<input type="number" step="0.01" value={value.vmpV} onChange={(e) => set("vmpV", num(e.target.value))} /></label>
      <label>Voc (V)<input type="number" step="0.01" value={value.vocV} onChange={(e) => set("vocV", num(e.target.value))} /></label>
      <label>Isc (A)<input type="number" step="0.01" value={value.iscA} onChange={(e) => set("iscA", num(e.target.value))} /></label>
      <label>Gamma (%/C)<input type="number" step="0.0001" value={value.gammaFracPerC} onChange={(e) => set("gammaFracPerC", num(e.target.value))} /></label>
      <label>Price (KES)<input type="number" value={value.price} onChange={(e) => set("price", num(e.target.value))} /></label>
      <label>Confidence
        <select value={value.confidence} onChange={(e) => set("confidence", e.target.value as DataConfidence)}>
          {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
    </div>
  );
}

export function BatteryFields({ value, set, idPlaceholder }: { value: BatteryProduct; set: (key: keyof BatteryProduct, value: unknown) => void; idPlaceholder?: string }) {
  return (
    <div className="admin-edit-grid">
      <label>ID<input placeholder={idPlaceholder} value={value.id} onChange={(e) => set("id", e.target.value)} /></label>
      <label>Brand<input value={value.brand} onChange={(e) => set("brand", e.target.value)} /></label>
      <label>Model<input value={value.model} onChange={(e) => set("model", e.target.value)} /></label>
      <label>Class
        <select value={value.batteryClass} onChange={(e) => set("batteryClass", e.target.value as Exclude<BatteryClass, "none">)}>
          {["LV", "HV"].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Module kWh<input type="number" step="0.01" value={value.moduleKwh} onChange={(e) => set("moduleKwh", num(e.target.value))} /></label>
      <label>Module V<input type="number" step="0.1" value={value.moduleVoltageV} onChange={(e) => set("moduleVoltageV", num(e.target.value))} /></label>
      <label>Min modules/bank<input type="number" value={value.minModulesPerBank} onChange={(e) => set("minModulesPerBank", num(e.target.value))} /></label>
      <label>Max modules/bank<input type="number" value={value.maxModulesPerBank} onChange={(e) => set("maxModulesPerBank", num(e.target.value))} /></label>
      <label>Max banks<input type="number" value={value.maxBanks} onChange={(e) => set("maxBanks", num(e.target.value))} /></label>
      <label>Max cont C<input type="number" step="0.1" value={value.maxContinuousC} onChange={(e) => set("maxContinuousC", num(e.target.value))} /></label>
      <label>Price (KES)<input type="number" value={value.price} onChange={(e) => set("price", num(e.target.value))} /></label>
      <label>BDU price (KES)<input type="number" value={value.bduPrice} onChange={(e) => set("bduPrice", num(e.target.value))} /></label>
      <label>Confidence
        <select value={value.confidence} onChange={(e) => set("confidence", e.target.value as DataConfidence)}>
          {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
    </div>
  );
}

export function EvChargerFields({ value, set }: { value: EvChargerProduct; set: (key: keyof EvChargerProduct, value: unknown) => void }) {
  return (
    <div className="admin-edit-grid">
      <label>ID<input value={value.id} onChange={(e) => set("id", e.target.value)} /></label>
      <label>Brand<input value={value.brand} onChange={(e) => set("brand", e.target.value)} /></label>
      <label>Model<input value={value.model} onChange={(e) => set("model", e.target.value)} /></label>
      <label>Type
        <select value={value.type} onChange={(e) => set("type", e.target.value as "AC" | "DC")}>
          {["AC", "DC"].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Rated Power (kW)<input type="number" step="0.1" value={value.ratedKw} onChange={(e) => set("ratedKw", num(e.target.value))} /></label>
      <label>Ports<input type="number" value={value.ports} onChange={(e) => set("ports", num(e.target.value))} /></label>
      <label>Price (KES)<input type="number" value={value.price} onChange={(e) => set("price", num(e.target.value))} /></label>
      <label>Confidence
        <select value={value.confidence} onChange={(e) => set("confidence", e.target.value as DataConfidence)}>
          {CONFIDENCE_OPTIONS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
    </div>
  );
}
