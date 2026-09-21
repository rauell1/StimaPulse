import { describe, it, expect } from "vitest";
import {
  calculatePipeFrictionLossM,
  sizeWaterPumpingSystem,
} from "./water-pumping-sizing";

describe("Solar Water Pumping & Borehole Sizing Engine", () => {
  describe("calculatePipeFrictionLossM", () => {
    it("returns zero for zero or negative values", () => {
      expect(calculatePipeFrictionLossM(0, 100, 50)).toBe(0);
      expect(calculatePipeFrictionLossM(10, 0, 50)).toBe(0);
      expect(calculatePipeFrictionLossM(10, 100, 0)).toBe(0);
    });

    it("calculates realistic pipe friction for HDPE pipe", () => {
      // 5 m3/h through 100m of 50mm pipe
      const loss = calculatePipeFrictionLossM(5, 100, 50);
      expect(loss).toBeGreaterThan(0.5);
      expect(loss).toBeLessThan(5.0);
    });

    it("scales non-linearly with flow rate", () => {
      const loss5 = calculatePipeFrictionLossM(5, 100, 50);
      const loss10 = calculatePipeFrictionLossM(10, 100, 50);
      // Q^1.852: doubling flow roughly increases friction by ~3.6x
      expect(loss10 / loss5).toBeGreaterThan(3.0);
    });
  });

  describe("sizeWaterPumpingSystem", () => {
    it("sizes a community borehole solar pumping system correctly", () => {
      const result = sizeWaterPumpingSystem({
        staticWaterLevelM: 45,
        drawdownM: 10,
        dischargeElevationM: 15,
        dailyWaterDemandM3: 30, // 30,000 liters / day
        peakSunHours: 5.5,
        capexMinor: 1_800_000_00, // 1.8M KES
      });

      expect(result.totalDynamicHeadM).toBeGreaterThan(70);
      expect(result.designFlowM3H).toBeCloseTo(30 / 5.5, 1);
      expect(result.electricalPowerKw).toBeGreaterThan(1.0);
      expect(result.recommendedPvKwp).toBeGreaterThan(result.electricalPowerKw);
      expect(result.recommendedTankVolumeM3).toBe(45); // 30 * 1.5
      expect(result.tankAutonomyHours).toBe(36);
      expect(result.dieselDisplacedLitersYear).toBeGreaterThan(1000);
      expect(result.co2AvoidedKgYear).toBeGreaterThan(2500);
      expect(result.lcowMinorPerM3).toBeGreaterThan(0);
      expect(result.solarFraction).toBe(1.0);
    });

    it("handles zero friction or surface tanks cleanly", () => {
      const result = sizeWaterPumpingSystem({
        staticWaterLevelM: 20,
        drawdownM: 5,
        dischargeElevationM: 0,
        dailyWaterDemandM3: 10,
        pipeLengthM: 25,
        pipeDiameterMm: 63,
      });

      expect(result.totalDynamicHeadM).toBeGreaterThanOrEqual(25);
      expect(result.recommendedPvKwp).toBeGreaterThan(0);
      expect(result.annualWaterVolumeM3).toBe(3650);
    });
  });
});
