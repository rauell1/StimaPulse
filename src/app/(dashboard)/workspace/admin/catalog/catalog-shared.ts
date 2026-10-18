import type { Architecture, BatteryClass, DataConfidence, Phase } from "@/domain/sizing/catalog";

/**
 * Parses a numeric field. An empty or malformed entry becomes NaN rather
 * than a silent 0, so the server rejects it with a field-specific message
 * instead of writing a wrong price.
 */
export function num(value: string): number {
  if (value.trim() === "") return Number.NaN;
  return Number(value);
}

export const CONFIDENCE_OPTIONS: DataConfidence[] = ["confirmed", "indicative", "estimated"];
export const ARCH_OPTIONS: Architecture[] = ["hybrid", "grid-tied", "off-grid"];
export const PHASE_OPTIONS: Phase[] = ["1P", "3P"];
export const BATT_CLASS_OPTIONS: BatteryClass[] = ["LV", "HV", "none"];
export const BRANDS = ["Deye", "Solis", "Jinko", "GoodWe", "Huawei"] as const;

export function fmt(n: number) {
  return n.toLocaleString();
}
