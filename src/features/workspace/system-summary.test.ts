import { describe, expect, it } from "vitest";
import { approximateMoney, systemSummarySentence } from "./system-summary";

describe("systemSummarySentence", () => {
  it("describes solar, battery and cost in plain words", () => {
    expect(systemSummarySentence({ solarKwp: 10.48, batteryKwh: 13.82, currency: "KES", cost: 1_912_400 }))
      .toBe("About 10.5 kW of solar, a 13.8 kWh battery, about KES 1.9 million");
  });
  it("leaves out an unknown cost and says when there is no battery", () => {
    expect(systemSummarySentence({ solarKwp: 5, batteryKwh: 0, currency: "KES", cost: null }))
      .toBe("About 5.0 kW of solar, no battery");
  });
});

describe("approximateMoney", () => {
  it("rounds to thousands below a million", () => {
    expect(approximateMoney("USD", 12_345)).toBe("USD 12,000");
    expect(approximateMoney("USD", 950)).toBe("USD 950");
    expect(approximateMoney("USD", 0)).toBe("");
  });
});
