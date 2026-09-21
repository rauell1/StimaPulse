import { describe, it, expect } from "vitest";
import {
  countRainflowCycles,
  calculateArrheniusFactor,
  evaluateBatteryHealth,
} from "./battery-health";

describe("Battery Health & Degradation Engine", () => {
  describe("countRainflowCycles (ASTM E1049-85)", () => {
    it("returns empty array for empty or single point inputs", () => {
      expect(countRainflowCycles([])).toEqual([]);
      expect(countRainflowCycles([0.5])).toEqual([]);
    });

    it("extracts a simple full discharge-charge cycle", () => {
      // Starts at 1.0, discharges to 0.2, recharges to 1.0
      const soc = [1.0, 0.8, 0.6, 0.4, 0.2, 0.4, 0.6, 0.8, 1.0];
      const cycles = countRainflowCycles(soc);
      expect(cycles.length).toBeGreaterThanOrEqual(1);

      // Total equivalent cycle range should equal 0.8
      const totalRange = cycles.reduce((sum, c) => sum + c.range * c.count, 0);
      expect(totalRange).toBeCloseTo(0.8, 2);
    });

    it("handles complex multi-cycle day with micro-cycling", () => {
      // Morning discharge (1.0 -> 0.6), solar bump (0.6 -> 0.8), afternoon dip (0.8 -> 0.7), evening discharge (0.7 -> 0.3)
      const soc = [1.0, 0.9, 0.8, 0.7, 0.6, 0.7, 0.8, 0.7, 0.5, 0.4, 0.3, 0.3];
      const cycles = countRainflowCycles(soc);
      expect(cycles.length).toBeGreaterThan(0);
      for (const c of cycles) {
        expect(c.range).toBeGreaterThan(0);
        expect(c.mean).toBeGreaterThanOrEqual(0);
        expect(c.mean).toBeLessThanOrEqual(1);
        expect([0.5, 1.0]).toContain(c.count);
      }
    });

    it("ignores constant SOC flatlines", () => {
      const flat = [0.8, 0.8, 0.8, 0.8];
      expect(countRainflowCycles(flat)).toEqual([]);
    });
  });

  describe("calculateArrheniusFactor", () => {
    it("evaluates to exactly 1.0 at reference 25°C", () => {
      const factor = calculateArrheniusFactor(25.0, 31500);
      expect(factor).toBeCloseTo(1.0, 4);
    });

    it("accelerates aging at higher temperatures", () => {
      const factor35C = calculateArrheniusFactor(35.0, 31500);
      const factor45C = calculateArrheniusFactor(45.0, 31500);
      expect(factor35C).toBeGreaterThan(1.0);
      expect(factor45C).toBeGreaterThan(factor35C);
      // At 35°C with 31.5 kJ/mol, factor is ~1.5x
      expect(factor35C).toBeGreaterThan(1.3);
      expect(factor35C).toBeLessThan(1.8);
    });

    it("decelerates aging below 25°C", () => {
      const factor15C = calculateArrheniusFactor(15.0, 31500);
      expect(factor15C).toBeLessThan(1.0);
      expect(factor15C).toBeGreaterThan(0.5);
    });
  });

  describe("evaluateBatteryHealth", () => {
    const canonicalSoc = [
      0.5, 0.45, 0.4, 0.35, 0.3, 0.25, // Overnight
      0.3, 0.45, 0.65, 0.85, 0.95, 1.0, // Solar charging
      1.0, 0.95, 0.9, 0.85, 0.8, 0.75, // Afternoon
      0.7, 0.65, 0.6, 0.55, 0.5, 0.5,  // Evening
    ];

    it("handles zero usable capacity gracefully", () => {
      const result = evaluateBatteryHealth({
        usableKwh: 0,
        maxChargeKw: 0,
        maxDischargeKw: 0,
        socByHour: canonicalSoc,
      });

      expect(result.healthScore).toBe(0);
      expect(result.healthGrade).toBe("Degraded");
      expect(result.remainingUsefulLifeYears).toBe(0);
      expect(result.recommendedReplacementYear).toBeNull();
      expect(result.lcosThroughputMinor).toBeNull();
    });

    it("computes long lifetime and excellent score for LFP under standard conditions", () => {
      const result = evaluateBatteryHealth({
        usableKwh: 50,
        maxChargeKw: 25,
        maxDischargeKw: 25,
        socByHour: canonicalSoc,
        ambientTempC: 25,
        chemistry: "LFP",
        capexMinor: 2_500_000_00, // $25,000 or 2.5M KES
        replacementCostMinor: 1_800_000_00,
      });

      expect(result.chemistry).toBe("LFP");
      expect(result.healthScore).toBeGreaterThanOrEqual(80);
      expect(result.healthGrade).toMatch(/Good|Excellent/);
      expect(result.remainingUsefulLifeYears).toBeGreaterThanOrEqual(10);
      expect(result.efcPerDay).toBeGreaterThan(0.5);
      expect(result.efcPerYear).toBeGreaterThan(200);
      expect(result.degradationCurve.length).toBe(16); // Years 0 to 15
      expect(result.degradationCurve[0].retentionFrac).toBe(1.0);
      expect(result.retentionAtYear10).toBeGreaterThan(0.75);
      expect(result.lcosThroughputMinor).toBeGreaterThan(0);
      expect(result.warrantyRiskLevel).toBe("LOW");
    });

    it("flags elevated warranty risk under harsh hot desert climates (42°C)", () => {
      const result = evaluateBatteryHealth({
        usableKwh: 50,
        maxChargeKw: 25,
        maxDischargeKw: 25,
        socByHour: canonicalSoc,
        ambientTempC: 42, // Garissa / Turkana hot climate
        chemistry: "LFP",
      });

      expect(result.warrantyRiskLevel).toMatch(/HIGH|CRITICAL/);
      expect(result.thermalAccelerationFactor).toBeGreaterThan(1.8);
      expect(result.warrantyRiskFactors.length).toBeGreaterThan(0);
      expect(result.healthScore).toBeLessThan(75);
      // RUL should be significantly reduced compared to 25°C
      expect(result.remainingUsefulLifeYears).toBeLessThan(12);
    });

    it("compares chemistry degradation rates correctly (LFP vs NMC)", () => {
      const lfp = evaluateBatteryHealth({
        usableKwh: 100,
        maxChargeKw: 50,
        maxDischargeKw: 50,
        socByHour: canonicalSoc,
        ambientTempC: 30,
        chemistry: "LFP",
      });

      const nmc = evaluateBatteryHealth({
        usableKwh: 100,
        maxChargeKw: 50,
        maxDischargeKw: 50,
        socByHour: canonicalSoc,
        ambientTempC: 30,
        chemistry: "NMC",
      });

      // LFP has higher cycle life and lower degradation than NMC
      expect(lfp.retentionAtYear10).toBeGreaterThan(nmc.retentionAtYear10);
      expect(lfp.remainingUsefulLifeYears).toBeGreaterThan(nmc.remainingUsefulLifeYears);
      expect(lfp.healthScore).toBeGreaterThanOrEqual(nmc.healthScore);
    });

    it("flags deep discharge abuse when DoD exceeds manufacturer limits", () => {
      // 100% full swing from 1.0 to 0.0
      const abusiveSoc = [
        1.0, 0.8, 0.6, 0.4, 0.2, 0.0, 0.0, 0.0,
        0.2, 0.5, 0.8, 1.0, 1.0, 1.0, 1.0, 1.0,
        0.8, 0.6, 0.4, 0.2, 0.0, 0.0, 0.5, 1.0,
      ];

      const result = evaluateBatteryHealth({
        usableKwh: 20,
        maxChargeKw: 10,
        maxDischargeKw: 10,
        socByHour: abusiveSoc,
        ambientTempC: 25,
        chemistry: "LFP",
      });

      expect(result.maxDoD).toBeCloseTo(1.0, 2);
      const dodWarning = result.warrantyRiskFactors.find((f) => f.code === "EXCESSIVE_DOD");
      expect(dodWarning).toBeDefined();
    });
  });
});
