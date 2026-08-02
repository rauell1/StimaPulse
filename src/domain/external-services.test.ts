import { describe, expect, it } from "vitest";
import { allFixtures } from "./engine/fixtures";
import { forecastRequestSchema, optimizationResponseSchema, serviceUnavailable } from "./external-services";

describe("external service contracts", () => {
  it("accepts versioned forecast requests using the canonical input contract", () => {
    expect(forecastRequestSchema.parse({ contractVersion: "1", inputs: allFixtures()[0].inputs, horizonDays: 30, quantiles: ["p10", "p50", "p90"] }).horizonDays).toBe(30);
  });

  it("represents missing infrastructure honestly", () => {
    const response = serviceUnavailable("Forecast hosting is not configured.");
    expect(optimizationResponseSchema.parse(response).status).toBe("unavailable");
  });
});
