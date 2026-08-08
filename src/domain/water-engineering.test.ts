import { describe, expect, it } from "vitest";
import {
  calculateTestPumping,
  dailySafeProductionM3,
  pumpEnergy,
  requiredTankVolumeM3,
  storageAutonomyHours,
  totalDynamicHeadM,
  variancePercent,
  waterColumnM,
} from "./water-engineering";

describe("water engineering", () => {
  it("calculates drawdown and specific capacity", () => {
    expect(calculateTestPumping({ staticWaterLevelM: 28, pumpingWaterLevelM: 46, pumpingRateM3H: 12 }))
      .toEqual({ drawdownM: 18, specificCapacityM3HPerM: 12 / 18 });
  });

  it("rejects invalid drawdown", () => {
    expect(() => calculateTestPumping({ staticWaterLevelM: 40, pumpingWaterLevelM: 30, pumpingRateM3H: 10 })).toThrow(/deeper/);
  });

  it("calculates production, column and TDH", () => {
    expect(dailySafeProductionM3(8, 10)).toBe(80);
    expect(waterColumnM(180, 30)).toBe(150);
    expect(totalDynamicHeadM(60, 12, 15, 8)).toBe(95);
  });

  it("calculates deterministic pump power, energy and SEC", () => {
    const result = pumpEnergy({ flowM3H: 10, totalDynamicHeadM: 100, pumpEfficiency: 0.7, motorEfficiency: 0.9, operatingHoursPerDay: 8 });
    expect(result.hydraulicPowerKw).toBeCloseTo(2.724, 3);
    expect(result.electricalPowerKw).toBeCloseTo(4.324, 3);
    expect(result.dailyEnergyKwh).toBeCloseTo(34.59, 2);
    expect(result.specificEnergyKwhM3).toBeCloseTo(0.4324, 4);
  });

  it("calculates storage and planned-versus-actual variance", () => {
    expect(storageAutonomyHours(20, 40)).toBe(12);
    expect(requiredTankVolumeM3(40, 12)).toBe(20);
    expect(variancePercent(32, 29.4)).toBeCloseTo(-8.125, 3);
  });

  it("rejects impossible operating values", () => {
    expect(() => dailySafeProductionM3(4, 25)).toThrow(/24/);
    expect(() => waterColumnM(20, 30)).toThrow(/depth/);
    expect(() => pumpEnergy({ flowM3H: 2, totalDynamicHeadM: 20, pumpEfficiency: 0, motorEfficiency: 0.9, operatingHoursPerDay: 2 })).toThrow(/Pump efficiency/);
  });
});
