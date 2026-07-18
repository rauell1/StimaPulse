import type { HourFlow, PreviewResult } from "./schema";

export interface EnergySlice {
  label: string;
  kwh: number;
  color: string;
}

export interface EnergyInsights {
  demandSupply: EnergySlice[];
  solarDestination: EnergySlice[];
  servedKwh: number;
  demandKwh: number;
  renewableFrac: number | null;
}

const COLORS = {
  solar: "#84a900",
  battery: "#168568",
  grid: "#397eb8",
  generator: "#a86b2d",
  unserved: "#a63a32",
  export: "#6e8f9c",
  curtailed: "#b8b9ad",
};

function total(hours: HourFlow[], read: (hour: HourFlow) => number): number {
  return hours.reduce((sum, hour) => sum + read(hour), 0);
}

function nonZero(slices: EnergySlice[]): EnergySlice[] {
  return slices.filter((slice) => slice.kwh > 0.000_001);
}

/**
 * Derives presentation metrics from conserved hourly engine flows. Battery is
 * deliberately labelled as a delivery path, not an original energy source.
 */
export function energyInsights(result: PreviewResult): EnergyInsights {
  const directSolar = total(result.hours, (hour) =>
    Math.max(
      0,
      hour.solarAcKw -
        Math.max(hour.batteryKw, 0) -
        hour.gridExportKw -
        hour.curtailedKw,
    ),
  );
  const batteryDischarge = total(result.hours, (hour) =>
    Math.max(-hour.batteryKw, 0),
  );
  const batteryCharge = total(result.hours, (hour) =>
    Math.max(hour.batteryKw, 0),
  );
  const grid = total(result.hours, (hour) => hour.gridImportKw);
  const generator = total(result.hours, (hour) => hour.generatorKw);
  const unserved = total(result.hours, (hour) => hour.unservedKw);
  const exportKwh = total(result.hours, (hour) => hour.gridExportKw);
  const curtailed = total(result.hours, (hour) => hour.curtailedKw);
  const demandKwh = total(result.hours, (hour) => hour.loadKw + hour.evKw);

  return {
    demandSupply: nonZero([
      { label: "Direct solar", kwh: directSolar, color: COLORS.solar },
      { label: "Battery delivery", kwh: batteryDischarge, color: COLORS.battery },
      { label: "Grid import", kwh: grid, color: COLORS.grid },
      { label: "Generator", kwh: generator, color: COLORS.generator },
      { label: "Unserved", kwh: unserved, color: COLORS.unserved },
    ]),
    solarDestination: nonZero([
      { label: "Used directly", kwh: directSolar, color: COLORS.solar },
      { label: "Battery charging", kwh: batteryCharge, color: COLORS.battery },
      { label: "Grid export", kwh: exportKwh, color: COLORS.export },
      { label: "Curtailed", kwh: curtailed, color: COLORS.curtailed },
    ]),
    servedKwh: Math.max(0, demandKwh - unserved),
    demandKwh,
    renewableFrac: result.dispatch.renewableFrac,
  };
}
