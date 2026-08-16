import type {
  DispatchSummary,
  HourFlow,
  PreviewInputs,
  Tariff,
} from "../schema";
import type { SolarHour } from "./solar";

/**
 * Chronological dispatch over the representative day with battery state
 * threaded through every timestep (the V1 correction: one state path, SOC
 * rises on surplus and falls on deficit, subject to reserve and power
 * limits - and the same array renders in the UI).
 *
 * Tariff awareness ("hold for peak"): during deficit hours priced below
 * the day's top tier, the battery only discharges energy it will not need
 * to cover the remaining top-tier deficits - so a morning discharge cannot
 * strand the evening peak. The engine sees the whole deterministic day, so
 * the projection is exact for the preview's assumptions.
 *
 * Efficiency convention: round-trip efficiency is split symmetrically
 * (η_charge = η_discharge = √RTE). Stored energy is tracked at the cell;
 * flows are AC-side.
 *
 * Energy conservation is asserted by the caller via `conservationResidualKwh`:
 * sources (solar + import + generator + battery discharge) must equal sinks
 * (served load + served EV + export + battery charge) each hour by
 * construction; the residual reports accumulated numerical error.
 */

export const CONSERVATION_TOLERANCE_FRAC = 0.001;

export function priceByHour(tariff: Tariff): number[] {
  const prices = new Array<number>(24).fill(-1);
  for (const window of tariff.windows) {
    const end = window.endHour % 24;
    // end === start means the window wraps the full day.
    const length =
      end === window.startHour ? 24 : (end - window.startHour + 24) % 24;
    for (let i = 0; i < length; i++) {
      prices[(window.startHour + i) % 24] = window.pricePerKwhMinor;
    }
  }
  if (prices.some((p) => p < 0)) {
    throw new Error("Tariff windows must cover all 24 hours.");
  }
  return prices;
}

export function runDispatch(
  inputs: PreviewInputs,
  solar: SolarHour[],
  evKwByHour: number[],
  evUnservedKwh: number,
): { hours: HourFlow[]; summary: DispatchSummary } {
  const { battery, grid, generator } = inputs;
  const prices = priceByHour(inputs.tariff);
  const topPrice = Math.max(...prices);

  const etaHalf = Math.sqrt(battery.roundTripEffFrac);
  const reserveKwh = battery.usableKwh * battery.reserveFrac;
  let storedKwh = battery.usableKwh * battery.initialSocFrac;

  // Pre-battery net position per hour, for the hold-for-peak projection.
  const deficitKw = new Float64Array(24);
  for (let h = 0; h < 24; h++) {
    deficitKw[h] = Math.max(0, inputs.loadKwByHour[h] + evKwByHour[h] - solar[h].acKw);
  }

  /** Cell energy needed to cover top-tier deficits in hours > h. */
  function remainingPeakNeedKwh(afterHour: number): number {
    let need = 0;
    for (let h = afterHour + 1; h < 24; h++) {
      if (prices[h] === topPrice) need += deficitKw[h] / etaHalf;
    }
    return Math.min(need, battery.usableKwh - reserveKwh);
  }

  const hours: HourFlow[] = [];
  let throughput = 0;
  let residual = 0;
  let clipped = 0;

  for (let h = 0; h < 24; h++) {
    const solarAcKw = solar[h].acKw;
    clipped += solar[h].clippedKw;
    const loadKw = inputs.loadKwByHour[h];
    const evKw = evKwByHour[h];
    const gridUp = grid.available && !grid.outageHours.includes(h);
    const demandKw = loadKw + evKw;

    let batteryKw = 0;
    let gridImportKw = 0;
    let gridExportKw = 0;
    let generatorKw = 0;
    let curtailedKw = 0;
    let unservedKw = 0;

    const net = solarAcKw - demandKw;
    if (net >= 0) {
      // Surplus: battery first, then export, then curtail.
      const headroomKwh = Math.max(0, battery.usableKwh - storedKwh);
      const chargeKw = Math.min(net, battery.maxChargeKw, headroomKwh / etaHalf);
      storedKwh += chargeKw * etaHalf;
      batteryKw = chargeKw;
      let leftover = net - chargeKw;
      if (leftover > 0 && gridUp && grid.exportAllowed) {
        gridExportKw = Math.min(leftover, grid.exportLimitKw ?? leftover);
        leftover -= gridExportKw;
      }
      curtailedKw = leftover;
      throughput += chargeKw;
    } else {
      let deficit = -net;
      // Hold-for-peak: below the top tier, keep enough stored energy for
      // the remaining top-tier deficits (only where the grid can substitute).
      const isPeak = prices[h] === topPrice;
      const holdKwh = !isPeak && gridUp ? remainingPeakNeedKwh(h) : 0;
      const availableKwh = Math.max(0, storedKwh - reserveKwh - holdKwh);
      const dischargeKw = Math.min(
        deficit,
        battery.maxDischargeKw,
        availableKwh * etaHalf,
      );
      storedKwh -= dischargeKw / etaHalf;
      batteryKw = dischargeKw === 0 ? 0 : -dischargeKw; // avoid -0
      deficit -= dischargeKw;
      throughput += dischargeKw;

      if (deficit > 0 && gridUp) {
        gridImportKw = Math.min(deficit, grid.importLimitKw ?? deficit);
        deficit -= gridImportKw;
      }
      if (deficit > 0 && generator) {
        generatorKw = Math.min(deficit, generator.ratedKw);
        deficit -= generatorKw;
      }
      unservedKw = deficit;
    }

    const socFrac =
      battery.usableKwh > 0 ? storedKwh / battery.usableKwh : 0;

    // Per-hour AC-bus balance (charge/discharge as bus flows).
    const sources = solarAcKw + gridImportKw + generatorKw + Math.max(0, -batteryKw);
    const sinks =
      (demandKw - unservedKw) + gridExportKw + curtailedKw + Math.max(0, batteryKw);
    residual += sources - sinks;

    hours.push({
      hour: h,
      solarAcKw,
      loadKw,
      evKw,
      batteryKw,
      socFrac,
      gridImportKw,
      gridExportKw,
      generatorKw,
      curtailedKw,
      unservedKw,
      priceMinorPerKwh: prices[h],
    });
  }

  const sum = (f: (x: HourFlow) => number) =>
    hours.reduce((acc, x) => acc + f(x), 0);
  const solarKwhDay = sum((x) => x.solarAcKw);
  const loadKwhDay = sum((x) => x.loadKw);
  const evKwhDay = sum((x) => x.evKw);
  const gridImportKwhDay = sum((x) => x.gridImportKw);
  const gridExportKwhDay = sum((x) => x.gridExportKw);
  const generatorKwhDay = sum((x) => x.generatorKw);
  const curtailedKwhDay = sum((x) => x.curtailedKw);
  const unservedKwhDay = sum((x) => x.unservedKw);
  const servedKwh = loadKwhDay + evKwhDay - unservedKwhDay;

  // Demand-charge peak tracking. The baseline is the import peak the site
  // would see without battery discharge (solar present, battery disabled) -
  // the peak the utility would bill on - versus the system's actual peak
  // with the battery shaving it. Savings apply the tariff rate to the
  // shaved kW; the representative day's peak stands in for the month's.
  let baselinePeakImportKw = 0;
  for (let h = 0; h < 24; h++) {
    const gridUp = grid.available && !grid.outageHours.includes(h);
    if (!gridUp) continue;
    const baselineImport = Math.min(
      deficitKw[h],
      grid.importLimitKw ?? deficitKw[h],
    );
    baselinePeakImportKw = Math.max(baselinePeakImportKw, baselineImport);
  }
  const peakImportKw = Math.max(0, ...hours.map((x) => x.gridImportKw));
  const peakShavedKw = Math.max(0, baselinePeakImportKw - peakImportKw);
  const demandChargeRateMinor = inputs.tariff.demandChargePerKwMinor ?? 0;
  const demandChargeSavingMonthMinor = Math.round(
    peakShavedKw * demandChargeRateMinor,
  );

  const summary: DispatchSummary = {
    solarKwhDay,
    loadKwhDay,
    evKwhDay,
    evUnservedKwhDay: evUnservedKwh,
    gridImportKwhDay,
    gridExportKwhDay,
    generatorKwhDay,
    curtailedKwhDay,
    unservedKwhDay,
    batteryThroughputKwhDay: throughput,
    selfConsumptionFrac:
      solarKwhDay > 0
        ? (solarKwhDay - gridExportKwhDay - curtailedKwhDay) / solarKwhDay
        : null,
    renewableFrac:
      servedKwh > 0
        ? Math.max(0, servedKwh - gridImportKwhDay - generatorKwhDay) / servedKwh
        : null,
    minSocFrac: Math.min(...hours.map((x) => x.socFrac)),
    maxSocFrac: Math.max(...hours.map((x) => x.socFrac)),
    clippedKwhDay: clipped,
    conservationResidualKwh: residual,
    baselinePeakImportKw,
    peakImportKw,
    demandChargeSavingMonthMinor,
    demandChargeSavingYearMinor: Math.round(peakShavedKw * demandChargeRateMinor * 12),
  };

  return { hours, summary };
}
