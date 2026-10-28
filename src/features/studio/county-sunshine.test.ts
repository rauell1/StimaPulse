import { describe, expect, it } from "vitest";
import { COUNTIES, countySourceLabel, nearestCounty, shouldLoadCountySunshine, siteCounty } from "./county-sunshine";

const kisumu = COUNTIES.find(county => county.slug === "kisumu")!;
const nairobi = COUNTIES.find(county => county.slug === "nairobi")!;

describe("county-smart sunshine", () => {
  it("covers all 47 counties and finds the nearest headquarters town", () => {
    expect(COUNTIES).toHaveLength(47);
    expect(nearestCounty([34.75, -0.1]).slug).toBe("kisumu");
    expect(nearestCounty([36.8219, -1.2921]).slug).toBe("nairobi");
    expect(nearestCounty([39.67, -4.05]).slug).toBe("mombasa");
  });

  it("prefers the picked county, then the outline, then nothing", () => {
    const ring: Array<[number, number]> = [[34.76, -0.09], [34.77, -0.09], [34.77, -0.08]];
    expect(siteCounty({ countySlug: "nairobi", ring })).toBe(nairobi);
    expect(siteCounty({ countySlug: null, ring })).toBe(kisumu);
    expect(siteCounty({ ring: [] })).toBeNull();
  });

  it("loads once per county and never over site data or typed values", () => {
    expect(shouldLoadCountySunshine({ solarSource: null }, null, kisumu)).toBe(true);
    // Already tried this county (success or failure): no repeat request.
    expect(shouldLoadCountySunshine({ solarSource: null }, "kisumu", kisumu)).toBe(false);
    expect(shouldLoadCountySunshine({ solarSource: "NASA POWER, Kisumu (Kisumu County)" }, "kisumu", kisumu)).toBe(false);
    // The county changed after an automatic load: reload.
    expect(shouldLoadCountySunshine({ solarSource: "NASA POWER, Kisumu (Kisumu County)" }, "kisumu", nairobi)).toBe(true);
    // Site-specific or typed values (no automatic county marker) are kept.
    expect(shouldLoadCountySunshine({ solarSource: "user-input" }, null, nairobi)).toBe(false);
    expect(shouldLoadCountySunshine({ solarSource: null }, null, null)).toBe(false);
  });

  it("labels the source with the county and town within the draft limit", () => {
    expect(countySourceLabel("NASA POWER climatology", kisumu)).toBe("NASA POWER climatology, Kisumu (Kisumu County)");
    expect(countySourceLabel("x".repeat(400), kisumu)).toHaveLength(300);
  });
});
