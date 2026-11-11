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

    it("evaluates seasonal groundwater drawdown and warns if PV needs expansion", () => {
      const result = sizeWaterPumpingSystem({
        staticWaterLevelM: 50,
        drawdownM: 10,
        dischargeElevationM: 10,
        dailyWaterDemandM3: 40,
        seasonalWaterTableDropM: 15, // 15m drop in dry season (ASAL county)
      });

      expect(result.seasonalVariance).toBeDefined();
      expect(result.seasonalVariance?.drySeasonTotalHeadM).toBeGreaterThan(result.totalDynamicHeadM);
      expect(result.seasonalVariance?.drySeasonPvKwp).toBeGreaterThan(result.recommendedPvKwp);
      expect(result.seasonalVariance?.deltaPvKwp).toBeGreaterThan(0);
      expect(result.seasonalVariance?.advisory).toContain("Dry season water table drop");
    });
  });
});

// Independent references: computed by hand from Hazen-Williams (SI, C=140),
// P_h = rho*g*Q*H with rho=1000 kg/m3, g=9.80665 m/s2, and the documented
// demonstration assumptions (pump 0.70, motor 0.90, PV derate 0.80, 25% inverter
// margin, 0.45 L diesel/kWh, 2.68 kg CO2/L, undiscounted 2%/yr O&M). Cross-checked
// against a Darcy-Weisbach estimate (f=0.02) for 5 m3/h in 100 m of 50 mm pipe:
// 1.02 m versus 1.25 m Hazen-Williams. These are software checks, not certification.
describe("independent pumping references", () => {
  it("matches the hand-derived Hazen-Williams loss", () => {
    expect(calculatePipeFrictionLossM(5, 100, 50)).toBeCloseTo(1.2525, 3);
  });
  it("does not cap large friction losses (2 km of 40 mm pipe at 10 m3/h is about 268 m)", () => {
    expect(calculatePipeFrictionLossM(10, 2000, 40)).toBeCloseTo(268.08, 1);
    const result = sizeWaterPumpingSystem({ staticWaterLevelM: 10, drawdownM: 0, dischargeElevationM: 0, dailyWaterDemandM3: 55, peakSunHours: 5.5, pipeLengthM: 2000, pipeDiameterMm: 40 });
    expect(result.headBreakdown.frictionLossM).toBeCloseTo(268.1, 1);
    expect(result.totalDynamicHeadM).toBeCloseTo(278.1, 1);
  });
  it("reproduces the community borehole case value by value", () => {
    const result = sizeWaterPumpingSystem({ staticWaterLevelM: 45, drawdownM: 10, dischargeElevationM: 15, dailyWaterDemandM3: 30, peakSunHours: 5.5, capexMinor: 1_800_000_00 });
    expect(result).toMatchObject({
      designFlowM3H: 5.5, totalDynamicHeadM: 71.3, hydraulicPowerKw: 1.06, electricalPowerKw: 1.68,
      recommendedPvKwp: 2.2, recommendedInverterKw: 2.2, dailyEnergyKwh: 9.3, annualEnergyKwh: 3377,
      specificEnergyKwhPerM3: 0.308, dieselDisplacedLitersYear: 1013, co2AvoidedKgYear: 2715, lcowMinorPerM3: 2260,
    });
    expect(result.headBreakdown.frictionLossM).toBeCloseTo(1.3, 1);
  });

  it("levelizes the cost of water with discounting", () => {
    // Independent derivation (not from the engine): 20 years at 10%,
    // annuity factor A = (1 - 1.1^-20) / 0.1 = 8.513564.
    // Discounted cost = 180,000,000 x (1 + 0.02 x A) = 210,648,830 minor.
    // Discounted water = 30 m3 x 365 x A = 93,223.5 m3.
    // LCOW = 2,259.6 -> 2,260 minor per m3. The undiscounted ratio
    // (1,151) understated the cost by about half.
    const base = { staticWaterLevelM: 45, drawdownM: 10, dischargeElevationM: 15, dailyWaterDemandM3: 30, peakSunHours: 5.5, capexMinor: 180_000_000 };
    expect(sizeWaterPumpingSystem(base).lcowMinorPerM3).toBe(2260);
    // At 8%: A = 9.818147, LCOW = 180e6 x (1/(10950 x A) + 0.02/10950) = 2,003.
    expect(sizeWaterPumpingSystem({ ...base, discountRateFrac: 0.08 }).lcowMinorPerM3).toBe(2003);
    // A zero discount rate reduces to lifetime cost over lifetime water.
    expect(sizeWaterPumpingSystem({ ...base, discountRateFrac: 0 }).lcowMinorPerM3).toBe(1151);
  });

  it("uses the platform's 0.3 L/kWh generator figure for displaced diesel", () => {
    // 3,377 kWh/yr x 0.3 L/kWh = 1,013 L; x 2.68 kg CO2/L = 2,715 kg.
    const result = sizeWaterPumpingSystem({ staticWaterLevelM: 45, drawdownM: 10, dischargeElevationM: 15, dailyWaterDemandM3: 30, peakSunHours: 5.5 });
    expect(result.dieselDisplacedLitersYear).toBe(1013);
    expect(sizeWaterPumpingSystem({ staticWaterLevelM: 45, drawdownM: 10, dischargeElevationM: 15, dailyWaterDemandM3: 30, peakSunHours: 5.5, dieselLitersPerKwh: 0.45 }).dieselDisplacedLitersYear).toBe(1520);
  });
});
