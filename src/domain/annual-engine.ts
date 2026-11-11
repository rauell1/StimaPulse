import {
  ANNUAL_SCHEMA_VERSION,
  annualSimulationInputsSchema,
  type AnnualIntervalFlow,
  type AnnualPeriodSummary,
  type AnnualSimulationInputs,
  type AnnualSimulationResult,
} from "./annual-schema";

export const ANNUAL_ENGINE_VERSION = "2.3.0";
const CONSERVATION_TOLERANCE_FRAC = 0.001;
const STC_CELL_TEMP_C = 25;
const STC_IRRADIANCE_W_M2 = 1000;

function emptySummary(): AnnualPeriodSummary {
  return {
    solarKwh: 0,
    loadKwh: 0,
    evKwh: 0,
    gridImportKwh: 0,
    gridExportKwh: 0,
    generatorKwh: 0,
    curtailedKwh: 0,
    unservedKwh: 0,
    shedKwh: 0,
    batteryThroughputKwh: 0,
    importEnergyCostMinor: 0,
    exportCreditMinor: 0,
    demandChargeMinor: 0,
    fixedChargeMinor: 0,
  };
}

function addInterval(
  summary: AnnualPeriodSummary,
  flow: AnnualIntervalFlow,
  durationHours: number,
): void {
  summary.solarKwh += flow.solarAcKw * durationHours;
  summary.loadKwh += flow.loadKw * durationHours;
  summary.evKwh += flow.evKw * durationHours;
  summary.gridImportKwh += flow.gridImportKw * durationHours;
  summary.gridExportKwh += flow.gridExportKw * durationHours;
  summary.generatorKwh += flow.generatorKw * durationHours;
  summary.curtailedKwh += flow.curtailedKw * durationHours;
  summary.unservedKwh += flow.unservedKw * durationHours;
  summary.shedKwh = (summary.shedKwh ?? 0) + (flow.shedKw ?? 0) * durationHours;
  summary.batteryThroughputKwh += Math.abs(flow.batteryKw) * durationHours;
  // Import cost and export credit are settled per (month, price band) below
  // so feed-in and net-metering settlement share one code path.
}

function lifecycleFinancials(
  inputs: AnnualSimulationInputs,
  yearOneOperatingCostMinor: number,
): AnnualSimulationResult["financial"] {
  let lifecycle = inputs.financial.capexMinor;
  let discounted = inputs.financial.capexMinor;
  for (let year = 1; year <= inputs.financial.analysisYears; year++) {
    const escalation = (1 + inputs.financial.tariffEscalationFracPerYear) ** (year - 1);
    const operating = yearOneOperatingCostMinor * escalation + inputs.financial.annualOmMinor;
    const replacement = inputs.financial.replacements
      .filter((item) => item.year === year)
      .reduce((sum, item) => sum + item.costMinor, 0);
    lifecycle += operating + replacement;
    discounted +=
      (operating + replacement) / (1 + inputs.financial.discountRateFrac) ** year;
  }
  return {
    currency: inputs.currency,
    yearOneOperatingCostMinor: Math.round(yearOneOperatingCostMinor),
    lifecycleCostMinor: Math.round(lifecycle),
    discountedLifecycleCostMinor: Math.round(discounted),
  };
}

export function runAnnualSimulation(rawInputs: unknown): AnnualSimulationResult {
  const inputs = annualSimulationInputsSchema.parse(rawInputs);
  const durationHours = inputs.resolutionMinutes / 60;
  const startMs = Date.parse(inputs.startAt);
  const localMonth = inputs.series.solarAcKw ? new Intl.DateTimeFormat("en-GB", { timeZone:inputs.timezone,month:"numeric" }) : null;
  const outageIndices = new Set(inputs.grid.outageIndices);
  const etaHalf = Math.sqrt(inputs.battery.roundTripEffFrac);
  const reserveKwh = inputs.battery.usableKwh * inputs.battery.reserveFrac;
  let storedKwh = inputs.battery.usableKwh * inputs.battery.initialSocFrac;
  let batteryThroughputKwh = 0;
  let residualKwh = 0;
  let sourceThroughputKwh = 0;
  let outageHours = 0;

  /** AC solar output for interval `index`, after degradation and the inverter limit. */
  const solarAcAt = (index: number): number => {
    const elapsedYears = index / ((365 * 24 * 60) / inputs.resolutionMinutes);
    const pvCapacityFactor = Math.max(
      0,
      1 - inputs.pv.degradationFracPerYear * elapsedYears,
    );
    const irradiance = inputs.series.poaIrradianceWm2[index];
    const cellTempC =
      inputs.series.ambientTempC[index] +
      ((inputs.pv.noctC - 20) / 800) * irradiance;
    const temperatureFactor = Math.max(
      0,
      1 + inputs.pv.gammaFracPerC * (cellTempC - STC_CELL_TEMP_C),
    );
    const dcKw =
      inputs.pv.dcKwp *
      pvCapacityFactor *
      (irradiance / STC_IRRADIANCE_W_M2) *
      temperatureFactor *
      (1 - inputs.pv.soilingLossFrac) *
      (1 - inputs.pv.otherLossFrac) *
      (1 - inputs.pv.incidenceAngleLossFrac) *
      inputs.pv.availabilityFrac;
    const solarAcKw = Math.min(inputs.inverter.acKw, inputs.series.solarAcKw
      ? inputs.series.solarAcKw[index] * pvCapacityFactor
      : dcKw * inputs.inverter.efficiencyFrac);
    return solarAcKw;
  };

  // Outages are scheduled in the inputs, so the battery keeps the energy the
  // next outage block (within one day ahead) needs instead of spending it
  // beforehand. Precomputed backward: holdKwh[i] is the cell energy for the
  // outage block that starts after interval i.
  const count = inputs.series.loadKw.length;
  const essentialKw = inputs.grid.outageEssentialLoadKw;
  const shedApplies = inputs.grid.available && !inputs.generator && essentialKw !== undefined;
  const servedDemandAt = (index: number) => {
    const demand = inputs.series.loadKw[index] + inputs.series.evKw[index];
    return shedApplies && outageIndices.has(index) ? Math.min(demand, essentialKw!) : demand;
  };
  const holdKwh = new Float64Array(count);
  if (inputs.grid.available && outageIndices.size > 0 && inputs.battery.usableKwh > 0) {
    const lookahead = (24 * 60) / inputs.resolutionMinutes;
    let blockNeed = 0; // need from index onward to the end of its outage block
    let nextBlockNeed = 0;
    let distance = Number.POSITIVE_INFINITY;
    for (let index = count - 1; index >= 0; index--) {
      if (outageIndices.has(index)) {
        const solarEstimate = solarAcAt(index);
        const deficitKw = Math.max(0, servedDemandAt(index) - solarEstimate);
        blockNeed = (outageIndices.has(index + 1) ? blockNeed : 0) +
          Math.min(inputs.battery.maxDischargeKw, deficitKw) * durationHours / etaHalf;
        nextBlockNeed = blockNeed;
        distance = 0;
      } else {
        distance += 1;
        holdKwh[index] = distance <= lookahead ? nextBlockNeed : 0;
      }
    }
  }

  const months = Array.from({ length: 12 }, (_, month) => ({
    month: month + 1,
    peakImportKw: 0,
    ...emptySummary(),
  }));
  const annual = emptySummary();
  const intervals: AnnualIntervalFlow[] = [];
  // Import/export energy per calendar month, bucketed by import price band,
  // so monthly netting can settle exports against imports within a window.
  const monthlyWindows: Array<Map<number, { importKwh: number; exportKwh: number }>> =
    Array.from({ length: 12 }, () => new Map());

  for (let index = 0; index < inputs.series.loadKw.length; index++) {
    const timestampMs = startMs + index * inputs.resolutionMinutes * 60_000;
    const timestamp = new Date(timestampMs).toISOString();
    const monthIndex = localMonth ? Number(localMonth.format(new Date(timestampMs)))-1 : new Date(timestampMs).getUTCMonth();
    const elapsedYears = index / ((365 * 24 * 60) / inputs.resolutionMinutes);
    const batteryCapacityKwh = Math.max(
      reserveKwh,
      inputs.battery.usableKwh *
        (1 - inputs.battery.calendarFadeFracPerYear * elapsedYears),
    );
    storedKwh = Math.min(storedKwh, batteryCapacityKwh);

    const solarAcKw = solarAcAt(index);
    const loadKw = inputs.series.loadKw[index];
    const evKw = inputs.series.evKw[index];
    const demandKw = servedDemandAt(index);
    const shedKw = loadKw + evKw - demandKw;
    const gridUp = inputs.grid.available && !outageIndices.has(index);
    if (inputs.grid.available && !gridUp) outageHours += durationHours;

    let batteryKw = 0;
    let gridImportKw = 0;
    let gridExportKw = 0;
    let generatorKw = 0;
    let curtailedKw = 0;
    let unservedKw = 0;
    const netKw = solarAcKw - demandKw;

    if (netKw >= 0) {
      const chargeKw = Math.min(
        netKw,
        inputs.battery.maxChargeKw,
        Math.max(0, batteryCapacityKwh - storedKwh) / (etaHalf * durationHours),
      );
      batteryKw = chargeKw;
      storedKwh += chargeKw * etaHalf * durationHours;
      batteryThroughputKwh += chargeKw * durationHours;
      let remainingKw = netKw - chargeKw;
      if (gridUp && inputs.grid.exportAllowed) {
        gridExportKw = Math.min(remainingKw, inputs.grid.exportLimitKw ?? remainingKw);
        remainingKw -= gridExportKw;
      }
      curtailedKw = remainingKw;
    } else {
      let deficitKw = -netKw;
      const dischargeKw = Math.min(
        deficitKw,
        inputs.battery.maxDischargeKw,
        Math.max(0, storedKwh - reserveKwh - (gridUp ? Math.min(holdKwh[index], Math.max(0, batteryCapacityKwh - reserveKwh)) : 0)) * etaHalf / durationHours,
      );
      batteryKw = dischargeKw === 0 ? 0 : -dischargeKw;
      storedKwh = Math.max(0, storedKwh - dischargeKw * durationHours / etaHalf);
      batteryThroughputKwh += dischargeKw * durationHours;
      deficitKw -= dischargeKw;
      if (gridUp) {
        gridImportKw = Math.min(deficitKw, inputs.grid.importLimitKw ?? deficitKw);
        deficitKw -= gridImportKw;
      }
      if (inputs.generator && deficitKw > 0) {
        generatorKw = Math.min(deficitKw, inputs.generator.ratedKw);
        deficitKw -= generatorKw;
      }
      unservedKw = deficitKw;
    }

    const sourcesKw = solarAcKw + gridImportKw + generatorKw + Math.max(0, -batteryKw);
    const sinksKw =
      demandKw - unservedKw + gridExportKw + curtailedKw + Math.max(0, batteryKw);
    residualKwh += (sourcesKw - sinksKw) * durationHours;
    sourceThroughputKwh += sourcesKw * durationHours;

    const flow: AnnualIntervalFlow = {
      timestamp,
      solarAcKw,
      loadKw,
      evKw,
      batteryKw,
      socFrac: batteryCapacityKwh > 0 ? storedKwh / batteryCapacityKwh : 0,
      gridImportKw,
      gridExportKw,
      generatorKw,
      curtailedKw,
      unservedKw,
      shedKw,
      priceMinorPerKwh: inputs.tariff.importPriceMinorPerKwh[index],
    };
    intervals.push(flow);
    addInterval(months[monthIndex], flow, durationHours);
    addInterval(annual, flow, durationHours);
    months[monthIndex].peakImportKw = Math.max(
      months[monthIndex].peakImportKw,
      gridImportKw,
    );
    const window = monthlyWindows[monthIndex].get(flow.priceMinorPerKwh) ?? {
      importKwh: 0,
      exportKwh: 0,
    };
    window.importKwh += gridImportKw * durationHours;
    window.exportKwh += gridExportKw * durationHours;
    monthlyWindows[monthIndex].set(flow.priceMinorPerKwh, window);
  }

  // Settle energy charges per month and price band. Feed-in credits every
  // exported kWh; net-metering offsets exports against imports in the same
  // band first and only bills (or credits) the net position.
  const exportPriceMinor = inputs.tariff.exportPriceMinorPerKwh ?? 0;
  for (const month of months) {
    for (const [price, bucket] of monthlyWindows[month.month - 1]) {
      if (inputs.tariff.netting === "net-metering") {
        const netKwh = bucket.importKwh - bucket.exportKwh;
        if (netKwh > 0) {
          month.importEnergyCostMinor += netKwh * price;
        } else {
          month.exportCreditMinor += -netKwh * exportPriceMinor;
        }
      } else {
        month.importEnergyCostMinor += bucket.importKwh * price;
        month.exportCreditMinor += bucket.exportKwh * exportPriceMinor;
      }
    }
    annual.importEnergyCostMinor += month.importEnergyCostMinor;
    annual.exportCreditMinor += month.exportCreditMinor;
  }

  for (const month of months) {
    month.demandChargeMinor =
      month.peakImportKw *
      inputs.tariff.demandChargeMinorPerKwByMonth[month.month - 1];
    month.fixedChargeMinor = inputs.tariff.fixedChargeMinorPerMonth;
    annual.demandChargeMinor += month.demandChargeMinor;
    annual.fixedChargeMinor += month.fixedChargeMinor;
  }

  if (
    Math.abs(residualKwh) >
    CONSERVATION_TOLERANCE_FRAC * Math.max(sourceThroughputKwh, 1)
  ) {
    throw new Error(`Annual energy conservation violated: residual ${residualKwh} kWh.`);
  }

  const servedKwh = annual.loadKwh + annual.evKwh - annual.unservedKwh - (annual.shedKwh ?? 0);
  const gridCo2Kg =
    inputs.grid.emissionsKgPerKwh === null
      ? null
      : annual.gridImportKwh * inputs.grid.emissionsKgPerKwh;
  const generatorCo2Kg = inputs.generator
    ? annual.generatorKwh * inputs.generator.litersPerKwh * inputs.generator.co2KgPerLiter
    : 0;
  const generatorFuelCostMinor = inputs.generator
    ? annual.generatorKwh *
      inputs.generator.litersPerKwh *
      inputs.generator.fuelCostPerLiterMinor
    : 0;
  const yearOneOperatingCostMinor =
    annual.importEnergyCostMinor -
    annual.exportCreditMinor +
    annual.demandChargeMinor +
    annual.fixedChargeMinor +
    generatorFuelCostMinor;

  return {
    intervals,
    months,
    annual: {
      ...annual,
      renewableFrac:
        servedKwh > 0
          ? Math.max(0, servedKwh - annual.gridImportKwh - annual.generatorKwh) / servedKwh
          : null,
      selfConsumptionFrac:
        annual.solarKwh > 0
          ? (annual.solarKwh - annual.gridExportKwh - annual.curtailedKwh) / annual.solarKwh
          : null,
      equivalentBatteryCycles:
        inputs.battery.usableKwh > 0
          ? batteryThroughputKwh / (2 * inputs.battery.usableKwh)
          : 0,
      endingBatteryCapacityKwh: Math.max(
        reserveKwh,
        inputs.battery.usableKwh * (1 - inputs.battery.calendarFadeFracPerYear),
      ),
      outageHours,
      gridCo2Kg,
      generatorCo2Kg,
      conservationResidualKwh: residualKwh,
    },
    financial: lifecycleFinancials(inputs, yearOneOperatingCostMinor),
    metadata: {
      engineName: "StimaPulse-annual-ts",
      engineVersion: ANNUAL_ENGINE_VERSION,
      schemaVersion: ANNUAL_SCHEMA_VERSION,
      authority: "authoritative",
      intervalCount: intervals.length,
      provenance: inputs.provenance,
    },
  };
}
