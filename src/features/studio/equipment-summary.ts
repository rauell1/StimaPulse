import type { BuildableSystem } from "@/domain/sizing";

/**
 * Plain descriptions of how the sized equipment fits together, so the screen
 * states the pairing a designer would otherwise have to infer from model
 * numbers: which battery class the inverter takes, where the bank voltage
 * sits in its window, and how the panels are strung.
 */

const CLASS_LABEL = { HV: "high-voltage", LV: "low-voltage (48 V)" } as const;

/** "high-voltage battery port, 150 to 850 V", or null for an inverter with no battery port. */
export function inverterBatteryPort(sizing: BuildableSystem): string | null {
  const inverter = sizing.inverter.product;
  if (inverter.batteryClass !== "HV" && inverter.batteryClass !== "LV") return null;
  const window = inverter.batteryVoltageMinV !== null && inverter.batteryVoltageMaxV !== null
    ? `, ${inverter.batteryVoltageMinV} to ${inverter.batteryVoltageMaxV} V`
    : "";
  return `${CLASS_LABEL[inverter.batteryClass]} battery port${window}`;
}

/** Where the battery bank's voltage sits against the inverter's battery window. */
export function batteryBankFit(sizing: BuildableSystem): { text: string; ok: boolean } | null {
  const battery = sizing.battery;
  const inverter = sizing.inverter.product;
  if (!battery.product || battery.modules <= 0) return null;
  const sameClass = battery.product.batteryClass === inverter.batteryClass;
  const bank = `${CLASS_LABEL[battery.product.batteryClass]} bank at ${battery.bankVoltageV.toFixed(0)} V`;
  if (!sameClass) {
    return { ok: false, text: `${bank}, which does not match this inverter's battery port. Choose a matching battery or inverter.` };
  }
  if (inverter.batteryVoltageMinV === null || inverter.batteryVoltageMaxV === null) {
    return { ok: true, text: `${bank}, matching the inverter's battery port` };
  }
  const inside = battery.bankVoltageV >= inverter.batteryVoltageMinV && battery.bankVoltageV <= inverter.batteryVoltageMaxV;
  return {
    ok: inside,
    text: inside
      ? `${bank}, inside the inverter's ${inverter.batteryVoltageMinV} to ${inverter.batteryVoltageMaxV} V battery window`
      : `${bank}, outside the inverter's ${inverter.batteryVoltageMinV} to ${inverter.batteryVoltageMaxV} V battery window`,
  };
}

/** "4 strings of 8", or "3 strings of 8 and 1 of 7, one per MPPT" when the last string is shorter. */
export function stringLayout(sizing: BuildableSystem): string {
  const { panelCount, panelsPerString, stringCount } = sizing.pv;
  const plural = (count: number) => `${count} string${count === 1 ? "" : "s"}`;
  const shortString = panelCount - (stringCount - 1) * panelsPerString;
  if (stringCount <= 0 || shortString === panelsPerString) return `${plural(stringCount)} of ${panelsPerString}`;
  if (stringCount === 1) return `1 string of ${shortString}`;
  const ownMppt = stringCount <= sizing.inverter.units * sizing.inverter.product.mpptCount;
  return `${plural(stringCount - 1)} of ${panelsPerString} and 1 of ${shortString}${ownMppt ? ", one per MPPT" : ""}`;
}
