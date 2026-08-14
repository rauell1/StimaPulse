import { describe, expect, it } from "vitest";
import { approveMarketData, marketDataRecordSchema, submitMarketData } from "./market-data";
import { scheduleFleetCharging } from "./mobility";
import { planSeasonalSolarPumping } from "./productive-use";
import { evaluateFinancingCase } from "./project-finance";
import { normalizeQuote } from "./procurement";
import { reconcileTelemetry } from "./telemetry";

describe("phase 2 market data governance", () => {
  it("requires complete, reviewed evidence before approval", () => {
    const draft = marketDataRecordSchema.parse({
      id: "00000000-0000-4000-8000-000000000001",
      type: "tariff",
      countryCode: "KE",
      admin1: null,
      utility: "Fixture Utility",
      currency: "KES",
      version: "2026-01",
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      sourceUrl: "https://example.test/tariff",
      sourceTitle: "Fixture tariff",
      payload: { windows: [] },
      completeness: "complete",
      reviewStatus: "draft",
      reviewedBy: null,
      reviewedAt: null,
      notes: "",
    });
    const approved = approveMarketData(submitMarketData(draft), "reviewer-1", "2026-08-14T10:00:00Z");
    expect(approved.reviewStatus).toBe("approved");
  });
});

describe("phase 4 fleet and productive-use planning", () => {
  it("schedules vehicles by departure urgency within the site limit", () => {
    const result = scheduleFleetCharging({
      resolutionMinutes: 60,
      siteLimitKw: 20,
      chargers: [{ id: "dc", powerKw: 20, count: 1 }],
      vehicles: [{ id: "bus-1", batteryKwh: 100, arrivalIndex: 0, departureIndex: 3, arrivalSocFrac: 0.2, requiredDepartureSocFrac: 0.8, maximumChargeKw: 20, priority: 10 }],
    });
    expect(result.peakKw).toBe(20);
    expect(result.vehicles[0].shortfallKwh).toBe(0);
  });

  it("identifies seasonal water shortfalls and tank capacity", () => {
    const result = planSeasonalSolarPumping({
      demandM3ByMonth: new Array(12).fill(30),
      safeYieldM3H: 4,
      solarPumpingHoursByMonth: new Array(12).fill(6),
      totalDynamicHeadM: 80,
      pumpEfficiency: 0.7,
      motorEfficiency: 0.9,
      autonomyHours: 24,
    });
    expect(result.months[0].shortfallM3Day).toBe(6);
    expect(result.recommendedTankM3).toBe(30);
  });
});

describe("phase 5 finance", () => {
  it("produces debt service and DSCR", () => {
    const result = evaluateFinancingCase({
      projectCapexMinor: 10_000_000,
      annualRevenueMinor: 2_000_000,
      annualOperatingCostMinor: 300_000,
      analysisYears: 10,
      discountRateFrac: 0.1,
      structure: { type: "loan", equityMinor: 3_000_000, principalMinor: 7_000_000, annualInterestFrac: 0.1, tenorYears: 5 },
    });
    expect(result.cashflows[0].debtServiceMinor).toBeGreaterThan(0);
    expect(result.minimumDscr).toBeGreaterThan(0);
  });
});

describe("phase 6 procurement", () => {
  it("normalizes price and flags technical deviations", () => {
    const result = normalizeQuote({
      id: "00000000-0000-4000-8000-000000000002",
      rfqId: "00000000-0000-4000-8000-000000000003",
      supplierId: "supplier-1",
      currency: "USD",
      validUntil: "2026-09-01",
      leadTimeDays: 30,
      warrantyYears: 5,
      lines: [{ rfqLineId: "inv", offeredModel: "X", quantity: 1, unitPriceMinor: 100_000, specifications: { phase: "1P" }, deviationNotes: "" }],
    }, [{ id: "inv", category: "inverter", description: "Inverter", quantity: 1, unit: "unit", requiredSpecifications: { phase: "3P" }, approvedAlternatives: [] }], 130);
    expect(result.totalMinor).toBe(13_000_000);
    expect(result.technicallyCompliant).toBe(false);
  });
});

describe("phase 7 telemetry", () => {
  it("reconciles measured operation against expected intervals", () => {
    const timestamp = "2026-08-14T10:00:00Z";
    const result = reconcileTelemetry([{ timestamp, solarKw: 10, loadKw: 5, gridImportKw: 1 }], [{
      siteId: "00000000-0000-4000-8000-000000000004",
      timestamp,
      intervalMinutes: 60,
      source: "fixture",
      sourceDeviceId: "meter-1",
      solarKw: 9,
      loadKw: 5,
      gridImportKw: 2,
      gridExportKw: 0,
      batteryKw: 0,
      batterySocFrac: 0.5,
      generatorKw: 0,
      evChargingKw: 0,
      pumpKw: 0,
      waterFlowM3H: 0,
      quality: "measured",
    }]);
    expect(result.solarPerformanceRatio).toBe(0.9);
    expect(result.gridImportVarianceFrac).toBe(1);
  });
});
