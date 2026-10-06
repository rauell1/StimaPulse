"use client";

import type {
  BatteryProduct,
  CatalogItemGovernance,
  EvChargerProduct,
  InverterProduct,
  PanelProduct,
} from "@/domain/sizing/catalog";

const NEW_ITEM_GOVERNANCE: CatalogItemGovernance = {
  lifecycleStatus: "active",
  referenceUrl: null,
  replacedById: null,
};

export function SearchBox({ value, onChange, shown, total, placeholder }: {
  value: string;
  onChange: (next: string) => void;
  shown: number;
  total: number;
  placeholder: string;
}) {
  return <div className="admin-search">
    <input type="search" value={value} placeholder={placeholder} aria-label={placeholder}
      onChange={event => onChange(event.target.value)} />
    <span className="admin-search-count">{shown === total ? `${total} items` : `${shown} of ${total}`}</span>
    {value && <button className="admin-btn" onClick={() => onChange("")}>Clear</button>}
  </div>;
}

export function BulkPriceBar({ value, onChange, onApply, pending, count, filtered, noun }: {
  value: string;
  onChange: (next: string) => void;
  onApply: () => void;
  pending: boolean;
  count: number;
  filtered: boolean;
  noun: string;
}) {
  return <div className="admin-bulk">
    <label>
      Adjust price of {filtered ? `the ${count} filtered` : `all ${count}`} {noun}{count === 1 ? "" : "s"} by
      <input type="number" step="0.1" value={value} placeholder="e.g. 8" onChange={event => onChange(event.target.value)} />%
    </label>
    <button className="admin-btn" onClick={onApply} disabled={pending || count === 0 || value.trim() === ""}>
      {pending ? "Applying..." : "Apply"}
    </button>
  </div>;
}

export function blankInverter(): InverterProduct {
  return {
    id: "", brand: "Deye", model: "", architecture: "hybrid", phase: "3P",
    batteryClass: "HV", ratedAcKw: 10, maxPvKwp: 15, mpptCount: 2,
    maxBatteryCurrentA: 50, batteryVoltageMinV: 160, batteryVoltageMaxV: 800,
    maxParallelUnits: 10, efficiencyFrac: 0.98, price: 0, confidence: "indicative",
    governance: NEW_ITEM_GOVERNANCE,
  };
}

export function blankPanel(): PanelProduct {
  return {
    id: "", brand: "Jinko", model: "", watts: 580, vmpV: 42.59, vocV: 50.11,
    iscA: 14.37, gammaFracPerC: -0.0029, price: 0, confidence: "indicative",
    governance: NEW_ITEM_GOVERNANCE,
  };
}

export function blankBattery(): BatteryProduct {
  return {
    id: "", brand: "Dyness", model: "", batteryClass: "HV", moduleKwh: 5.12,
    moduleVoltageV: 51.2, minModulesPerBank: 3, maxModulesPerBank: 15,
    maxBanks: 8, maxContinuousC: 1, price: 0, bduPrice: 0, confidence: "indicative",
    governance: NEW_ITEM_GOVERNANCE,
  };
}

export function blankEvCharger(): EvChargerProduct {
  return {
    id: "", brand: "", model: "", type: "AC", ratedKw: 0, ports: 1,
    price: 0, confidence: "indicative", governance: NEW_ITEM_GOVERNANCE,
  };
}
