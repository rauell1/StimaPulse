export interface TestPumpingInput {
  staticWaterLevelM: number;
  pumpingWaterLevelM: number;
  pumpingRateM3H: number;
}

export interface PumpEnergyInput {
  flowM3H: number;
  totalDynamicHeadM: number;
  pumpEfficiency: number;
  motorEfficiency: number;
  operatingHoursPerDay: number;
}

export interface WaterEngineeringResult {
  drawdownM: number;
  specificCapacityM3HPerM: number;
}

const WATER_DENSITY_KG_M3 = 1000;
const GRAVITY_M_S2 = 9.80665;

function finiteNonNegative(label: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite, non-negative number.`);
  }
}

export function calculateTestPumping(input: TestPumpingInput): WaterEngineeringResult {
  finiteNonNegative("Static water level", input.staticWaterLevelM);
  finiteNonNegative("Pumping water level", input.pumpingWaterLevelM);
  finiteNonNegative("Pumping rate", input.pumpingRateM3H);
  const drawdownM = input.pumpingWaterLevelM - input.staticWaterLevelM;
  if (drawdownM <= 0) {
    throw new RangeError("Pumping water level must be deeper than static water level.");
  }
  return {
    drawdownM,
    specificCapacityM3HPerM: input.pumpingRateM3H / drawdownM,
  };
}

export function dailySafeProductionM3(flowM3H: number, hoursPerDay: number): number {
  finiteNonNegative("Flow", flowM3H);
  finiteNonNegative("Operating hours", hoursPerDay);
  if (hoursPerDay > 24) throw new RangeError("Operating hours cannot exceed 24 hours per day.");
  return flowM3H * hoursPerDay;
}

export function waterColumnM(effectiveDepthM: number, staticWaterLevelM: number): number {
  finiteNonNegative("Effective depth", effectiveDepthM);
  finiteNonNegative("Static water level", staticWaterLevelM);
  const column = effectiveDepthM - staticWaterLevelM;
  if (column < 0) throw new RangeError("Static water level cannot exceed effective borehole depth.");
  return column;
}

export function totalDynamicHeadM(
  pumpingWaterLevelM: number,
  dischargeElevationM: number,
  pressureHeadM: number,
  frictionLossM: number,
): number {
  [pumpingWaterLevelM, dischargeElevationM, pressureHeadM, frictionLossM].forEach((value) =>
    finiteNonNegative("TDH component", value),
  );
  return pumpingWaterLevelM + dischargeElevationM + pressureHeadM + frictionLossM;
}

export function pumpEnergy(input: PumpEnergyInput) {
  finiteNonNegative("Flow", input.flowM3H);
  finiteNonNegative("Total dynamic head", input.totalDynamicHeadM);
  finiteNonNegative("Operating hours", input.operatingHoursPerDay);
  if (input.operatingHoursPerDay > 24) throw new RangeError("Operating hours cannot exceed 24 hours per day.");
  if (input.pumpEfficiency <= 0 || input.pumpEfficiency > 1) throw new RangeError("Pump efficiency must be greater than 0 and at most 1.");
  if (input.motorEfficiency <= 0 || input.motorEfficiency > 1) throw new RangeError("Motor efficiency must be greater than 0 and at most 1.");

  const flowM3S = input.flowM3H / 3600;
  const hydraulicPowerKw = (WATER_DENSITY_KG_M3 * GRAVITY_M_S2 * flowM3S * input.totalDynamicHeadM) / 1000;
  const electricalPowerKw = hydraulicPowerKw / (input.pumpEfficiency * input.motorEfficiency);
  const dailyEnergyKwh = electricalPowerKw * input.operatingHoursPerDay;
  const dailyVolumeM3 = input.flowM3H * input.operatingHoursPerDay;
  return {
    hydraulicPowerKw,
    electricalPowerKw,
    dailyEnergyKwh,
    specificEnergyKwhM3: dailyVolumeM3 > 0 ? dailyEnergyKwh / dailyVolumeM3 : 0,
  };
}

export function storageAutonomyHours(usableVolumeM3: number, demandM3Day: number): number | null {
  finiteNonNegative("Usable storage", usableVolumeM3);
  finiteNonNegative("Daily demand", demandM3Day);
  return demandM3Day === 0 ? null : (usableVolumeM3 / demandM3Day) * 24;
}

export function requiredTankVolumeM3(demandM3Day: number, autonomyHours: number): number {
  finiteNonNegative("Daily demand", demandM3Day);
  finiteNonNegative("Autonomy", autonomyHours);
  return demandM3Day * (autonomyHours / 24);
}

export function variancePercent(expected: number, actual: number): number | null {
  finiteNonNegative("Expected value", expected);
  finiteNonNegative("Actual value", actual);
  return expected === 0 ? null : ((actual - expected) / expected) * 100;
}
