import { pumpEnergy, requiredTankVolumeM3 } from "./water-engineering";

export interface SeasonalWaterPlan {
  demandM3ByMonth: number[];
  safeYieldM3H: number;
  solarPumpingHoursByMonth: number[];
  totalDynamicHeadM: number;
  pumpEfficiency: number;
  motorEfficiency: number;
  autonomyHours: number;
}

export function planSeasonalSolarPumping(plan: SeasonalWaterPlan) {
  if (plan.demandM3ByMonth.length !== 12 || plan.solarPumpingHoursByMonth.length !== 12) {
    throw new Error("Seasonal water planning requires twelve monthly values.");
  }
  const months = plan.demandM3ByMonth.map((demandM3Day, index) => {
    const availableHours = plan.solarPumpingHoursByMonth[index];
    const requiredFlowM3H = availableHours > 0 ? demandM3Day / availableHours : Number.POSITIVE_INFINITY;
    const feasibleFlowM3H = Math.min(requiredFlowM3H, plan.safeYieldM3H);
    const energy = pumpEnergy({
      flowM3H: feasibleFlowM3H,
      totalDynamicHeadM: plan.totalDynamicHeadM,
      pumpEfficiency: plan.pumpEfficiency,
      motorEfficiency: plan.motorEfficiency,
      operatingHoursPerDay: availableHours,
    });
    return {
      month: index + 1,
      demandM3Day,
      feasibleFlowM3H,
      deliveredM3Day: feasibleFlowM3H * availableHours,
      shortfallM3Day: Math.max(0, demandM3Day - feasibleFlowM3H * availableHours),
      dailyEnergyKwh: energy.dailyEnergyKwh,
    };
  });
  const designDemandM3Day = Math.max(...plan.demandM3ByMonth);
  return {
    months,
    recommendedTankM3: requiredTankVolumeM3(designDemandM3Day, plan.autonomyHours),
    peakElectricalPowerKw: Math.max(...months.map((month) =>
      month.dailyEnergyKwh / Math.max(plan.solarPumpingHoursByMonth[month.month - 1], 1))),
  };
}
