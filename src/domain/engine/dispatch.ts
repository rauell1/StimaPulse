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
 * Opening charge: by default the day is periodic (it closes at the charge
 * it opened with, see `SocMode`), because the representative day stands for
 * every day of its period.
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

/**
 * How the battery's opening charge is chosen.
 * - "periodic" (default): the representative day stands for every day of the
 *   period, so it must close at the charge it opened with. The opening charge
 *   is solved so the day repeats exactly; otherwise energy drained from the
 *   opening charge would be counted as a free daily saving.
 * - "chronological": the day starts at `battery.initialSocFrac` and may end
 *   anywhere (multi-day playback threads the closing charge into the next day).
 */
export type SocMode = "periodic" | "chronological";

interface DayRun {
  hours: HourFlow[];
  throughput: number;
  residual: number;
  clipped: number;
  endStoredKwh: number;
}

export function runDispatch(
  inputs: PreviewInputs,
  solar: SolarHour[],
  evKwByHour: number[],
  evUnservedKwh: number,
  socMode: SocMode = "periodic",
): { hours: HourFlow[]; summary: DispatchSummary } {
  const { battery, grid, generator } = inputs;
  const prices = priceByHour(inputs.tariff);
  const topPrice = Math.max(...prices);

  const etaHalf = Math.sqrt(battery.roundTripEffFrac);
  const reserveKwh = battery.usableKwh * battery.reserveFrac;
  const essentialKw = grid.outageEssentialLoadKw;
  const isOutage = (h: number) => !grid.available || grid.outageHours.includes(h);
  const gridUpAt = (h: number) => grid.available && !grid.outageHours.includes(h);

  /**
   * Demand the system must serve in hour h. During a grid outage without a
   * generator, only the essential (backed-up) load stays connected when an
   * essential load is given; the rest is shed, not "unserved".
   */
  const servedDemandKw = (h: number) => {
    const demand = inputs.loadKwByHour[h] + evKwByHour[h];
    return grid.available && !gridUpAt(h) && !generator && essentialKw !== undefined
      ? Math.min(demand, essentialKw)
      : demand;
  };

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
    return need;
  }

  /**
   * Cell energy needed to carry the next scheduled grid outage after hour h
   * (looking ahead cyclically through the repeating day). Outage hours are
   * known in advance, so the battery keeps that energy instead of spending
   * it on ordinary self-consumption beforehand.
   */
  const outageNeedAfter = new Float64Array(24);
  if (grid.available && grid.outageHours.length > 0) {
    for (let h = 0; h < 24; h++) {
      let need = 0;
      let inBlock = false;
      for (let step = 1; step < 24; step++) {
        const j = (h + step) % 24;
        if (isOutage(j)) {
          inBlock = true;
          need += Math.min(battery.maxDischargeKw, Math.max(0, servedDemandKw(j) - solar[j].acKw)) / etaHalf;
        } else if (inBlock) {
          break;
        }
      }
      outageNeedAfter[h] = need;
    }
  }

  function simulate(startStoredKwh: number): DayRun {
    let storedKwh = startStoredKwh;
    const hours: HourFlow[] = [];
    let throughput = 0;
    let residual = 0;
    let clipped = 0;

    for (let h = 0; h < 24; h++) {
      const solarAcKw = solar[h].acKw;
      clipped += solar[h].clippedKw;
      const loadKw = inputs.loadKwByHour[h];
      const evKw = evKwByHour[h];
      const gridUp = gridUpAt(h);
      const demandKw = servedDemandKw(h);
      const shedKw = loadKw + evKw - demandKw;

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
        // While the grid can substitute, keep enough stored energy for the
        // remaining top-tier deficits (below the top tier) and for the next
        // scheduled outage.
        const peakHold = !gridUp || prices[h] === topPrice ? 0 : remainingPeakNeedKwh(h);
        const outageHold = gridUp ? outageNeedAfter[h] : 0;
        const holdKwh = Math.min(peakHold + outageHold, Math.max(0, battery.usableKwh - reserveKwh));
        const availableKwh = Math.max(0, storedKwh - reserveKwh - holdKwh);
        const dischargeKw = Math.min(
          deficit,
          battery.maxDischargeKw,
          availableKwh * etaHalf,
        );
        // Clear floating-point dust so an emptied battery reads exactly 0.
        storedKwh = Math.max(0, storedKwh - dischargeKw / etaHalf);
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
        shedKw,
        priceMinorPerKwh: prices[h],
      });
    }
    return { hours, throughput, residual, clipped, endStoredKwh: storedKwh };
  }

  const initialStoredKwh = battery.usableKwh * battery.initialSocFrac;
  const day = socMode === "periodic" && battery.usableKwh > 0
    ? simulate(periodicOpeningCharge(simulate, initialStoredKwh, battery.usableKwh))
    : simulate(initialStoredKwh);
  const { hours, throughput, residual, clipped } = day;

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
  const shedKwhDay = sum((x) => x.shedKw ?? 0);
  const servedKwh = loadKwhDay + evKwhDay - unservedKwhDay - shedKwhDay;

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
    shedKwhDay,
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

/**
 * Opening stored energy (kWh) at which the day closes where it opened.
 * g(s) = end(s) - s is continuous, g(0) >= 0 and g(capacity) <= 0, so a root
 * exists and bisection finds it deterministically. When the requested
 * opening charge already repeats (for example a battery that never cycles)
 * it is kept unchanged.
 */
export function periodicOpeningCharge(
  simulate: (startStoredKwh: number) => { endStoredKwh: number },
  initialStoredKwh: number,
  capacityKwh: number,
): number {
  const tolerance = 1e-9 * Math.max(1, capacityKwh);
  const gap = (start: number) => simulate(start).endStoredKwh - start;
  const g0 = gap(initialStoredKwh);
  if (Math.abs(g0) <= tolerance) return initialStoredKwh;
  let lo = g0 > 0 ? initialStoredKwh : 0;
  let hi = g0 > 0 ? capacityKwh : initialStoredKwh;
  for (let i = 0; i < 80 && hi - lo > tolerance; i++) {
    const mid = (lo + hi) / 2;
    if (gap(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
