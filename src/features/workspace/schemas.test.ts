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
  const valid = { name: "Nairobi HQ", countryCode: "KE", timezone: "Africa/Nairobi" };

  it("accepts a valid site for every supported market", () => {
    for (const market of SUPPORTED_MARKETS) {
      const result = siteInputSchema.safeParse({
        name: "Site",
        countryCode: market.countryCode,
        timezone: market.timezone,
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
    expect(siteInputSchema.safeParse({ countryCode: "KE", timezone: "Africa/Nairobi" }).success).toBe(false);
  });
});

describe("SUPPORTED_MARKETS", () => {
  it("matches the 8 seeded regional presets", () => {
    expect(SUPPORTED_MARKETS.map((m) => m.countryCode).sort()).toEqual([
      "EG", "GH", "KE", "NG", "RW", "TZ", "UG", "ZA",
    ]);
  });
});
