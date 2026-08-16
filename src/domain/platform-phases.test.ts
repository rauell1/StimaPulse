import { describe, expect, it } from "vitest";
import { approveMarketData, marketDataRecordSchema, rejectMarketData, submitMarketData } from "./market-data";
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

  it("rejects an in-review record with reviewer evidence", () => {
    const draft = marketDataRecordSchema.parse({
      id: "00000000-0000-4000-8000-000000000002",
      type: "tariff",
      countryCode: "KE",
      admin1: null,
      utility: "Fixture Utility",
      currency: "KES",
      version: "2026-02",
      effectiveFrom: "2026-02-01",
      effectiveTo: null,
      sourceUrl: "https://example.test/tariff-2",
      sourceTitle: "Fixture tariff 2",
      payload: { windows: [] },
      completeness: "complete",
      reviewStatus: "draft",
      reviewedBy: null,
      reviewedAt: null,
      notes: "Value looks inflated vs published rates",
    });
    const rejected = rejectMarketData(
      submitMarketData(draft),
      "reviewer-1",
      "2026-08-14T10:00:00Z",
    );
    expect(rejected.reviewStatus).toBe("rejected");
    expect(rejected.reviewedBy).toBe("reviewer-1");
    expect(rejected.reviewedAt).toBe("2026-08-14T10:00:00Z");
    // The rejection reason is carried on the record for the requester.
    expect(rejected.notes).toBe("Value looks inflated vs published rates");
  });

  it("restarts the review loop when a rejected record is resubmitted", () => {
    const draft = marketDataRecordSchema.parse({
      id: "00000000-0000-4000-8000-000000000004",
      type: "tariff",
      countryCode: "KE",
      admin1: null,
      utility: "Fixture Utility",
      currency: "KES",
      version: "2026-04",
      effectiveFrom: "2026-04-01",
      effectiveTo: null,
      sourceUrl: "https://example.test/tariff-4",
      sourceTitle: "Fixture tariff 4",
      payload: { windows: [] },
      completeness: "complete",
      reviewStatus: "draft",
      reviewedBy: null,
      reviewedAt: null,
      notes: "",
    });
    const rejected = rejectMarketData(
      submitMarketData(draft),
      "reviewer-1",
      "2026-08-14T10:00:00Z",
    );
    const resubmitted = submitMarketData(rejected);
    expect(resubmitted.reviewStatus).toBe("in-review");
    expect(resubmitted.reviewedBy).toBeNull();
    expect(resubmitted.reviewedAt).toBeNull();
  });

  it("will not resubmit a record that is not rejected", () => {
    const draft = marketDataRecordSchema.parse({
      id: "00000000-0000-4000-8000-000000000005",
      type: "tariff",
      countryCode: "KE",
      admin1: null,
      utility: "Fixture Utility",
      currency: "KES",
      version: "2026-05",
      effectiveFrom: "2026-05-01",
      effectiveTo: null,
      sourceUrl: "https://example.test/tariff-5",
      sourceTitle: "Fixture tariff 5",
      payload: { windows: [] },
      completeness: "complete",
      reviewStatus: "draft",
      reviewedBy: null,
      reviewedAt: null,
      notes: "",
    });
    const approved = approveMarketData(
      submitMarketData(draft),
      "reviewer-1",
      "2026-08-14T10:00:00Z",
    );
    expect(() => submitMarketData(approved))
      .toThrow("Only draft or rejected records can be submitted for review.");
  });

  it("only reviews records that are awaiting review", () => {
    const draft = marketDataRecordSchema.parse({
      id: "00000000-0000-4000-8000-000000000003",
      type: "tariff",
      countryCode: "KE",
      admin1: null,
      utility: "Fixture Utility",
      currency: "KES",
      version: "2026-03",
      effectiveFrom: "2026-03-01",
      effectiveTo: null,
      sourceUrl: "https://example.test/tariff-3",
      sourceTitle: "Fixture tariff 3",
      payload: { windows: [] },
      completeness: "complete",
      reviewStatus: "draft",
      reviewedBy: null,
      reviewedAt: null,
      notes: "",
    });
    expect(() => rejectMarketData(draft, "reviewer-1", "2026-08-14T10:00:00Z"))
      .toThrow("Record is not awaiting review.");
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
