import { describe, expect, it } from "vitest";
import {
  organizationInputSchema,
  siteInputSchema,
  SUPPORTED_MARKETS,
} from "./schemas";

describe("organizationInputSchema", () => {
  it("trims and accepts a normal name", () => {
    const result = organizationInputSchema.safeParse({ name: "  Kijani Energy " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.name).toBe("Kijani Energy");
  });

  it("rejects empty and whitespace-only names", () => {
    expect(organizationInputSchema.safeParse({ name: "" }).success).toBe(false);
    expect(organizationInputSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("rejects names over 200 characters", () => {
    expect(
      organizationInputSchema.safeParse({ name: "x".repeat(201) }).success,
    ).toBe(false);
  });
});

describe("siteInputSchema", () => {
  const valid = {
    name: "Nairobi HQ", countryCode: "KE", timezone: "Africa/Nairobi",
    gridEnabled: true, solarEnabled: true,
    evChargingEnabled: false, waterPumpingEnabled: false,
  };

  it("accepts a valid site for every supported market", () => {
    for (const market of SUPPORTED_MARKETS) {
      const result = siteInputSchema.safeParse({
        name: "Site",
        countryCode: market.countryCode,
        timezone: market.timezone,
        gridEnabled: true,
        solarEnabled: false,
        evChargingEnabled: false,
        waterPumpingEnabled: false,
      });
      expect(result.success).toBe(true);
    }
  });

  it("rejects unsupported countries", () => {
    expect(
      siteInputSchema.safeParse({ ...valid, countryCode: "FR" }).success,
    ).toBe(false);
    expect(
      siteInputSchema.safeParse({ ...valid, countryCode: "ke" }).success,
    ).toBe(false);
  });

  it("rejects arbitrary timezone strings", () => {
    expect(
      siteInputSchema.safeParse({ ...valid, timezone: "Mars/Olympus" }).success,
    ).toBe(false);
  });

  it("rejects a missing name without throwing", () => {
    expect(siteInputSchema.safeParse({ ...valid, name: undefined }).success).toBe(false);
  });

  it("accepts supported combinations", () => {
    const combinations = [
      { solarEnabled: true, evChargingEnabled: true, gridEnabled: false, waterPumpingEnabled: false },
      { solarEnabled: false, evChargingEnabled: true, gridEnabled: true, waterPumpingEnabled: false },
      { solarEnabled: true, evChargingEnabled: false, gridEnabled: false, waterPumpingEnabled: true },
      { solarEnabled: false, evChargingEnabled: false, gridEnabled: true, waterPumpingEnabled: true },
    ];
    for (const systems of combinations) {
      expect(siteInputSchema.safeParse({ ...valid, ...systems }).success).toBe(true);
    }
  });

  it("rejects a site without a system", () => {
    expect(siteInputSchema.safeParse({
      ...valid,
      gridEnabled: false,
      solarEnabled: false,
      evChargingEnabled: false,
      waterPumpingEnabled: false,
    }).success).toBe(false);
  });
});

describe("SUPPORTED_MARKETS", () => {
  it("includes all 54 African countries plus key global markets", () => {
    expect(SUPPORTED_MARKETS.length).toBeGreaterThanOrEqual(58);
    expect(SUPPORTED_MARKETS.map((m) => m.countryCode)).toContain("KE");
    expect(SUPPORTED_MARKETS.map((m) => m.countryCode)).toContain("UG");
    expect(SUPPORTED_MARKETS.map((m) => m.countryCode)).toContain("NG");
  });

  it("declares tariffIsPartial on every market so the UI can surface the unverified-data notice", () => {
    for (const market of SUPPORTED_MARKETS) {
      expect(typeof market.tariffIsPartial).toBe("boolean");
    }
  });
});
