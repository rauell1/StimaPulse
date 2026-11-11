import { describe, expect, it } from "vitest";
import { generateDeterministicAssistantReply } from "./deterministic-audit";
import type { PreviewAssistantContext } from "./preview-context";

describe("generateDeterministicAssistantReply", () => {
  const preview: PreviewAssistantContext = {
    authority: "preview",
    solarKwh: 45000,
    demandKwh: 50000,
    gridImportKwh: 12000,
    batteryThroughputKwh: 8500,
    renewablePct: 76,
    selfConsumptionPct: 92,
    curtailedKwh: 1500,
    unservedKwh: 0,
    pvKwp: 30,
    batteryKwh: 40,
    inverterKw: 25,
    warnings: ["Inverter zero-export limiter active"],
  };

  it("answers sunset/nighttime import questions using system numbers", () => {
    const reply = generateDeterministicAssistantReply(
      "Why is this system still importing energy after sunset?",
      preview,
    );
    expect(reply).toContain("Nighttime Energy Import");
    expect(reply).toContain("40.0 kWh battery bank");
    expect(reply).toContain("12,000 kWh/yr");
    expect(reply).toContain("deterministic engineering engine");
  });

  it("summarizes the system for general questions", () => {
    const reply = generateDeterministicAssistantReply("Tell me about this system", preview);
    expect(reply).toContain("30.0 kWp");
    expect(reply).toContain("25.0 kW");
    expect(reply).toContain("45,000 kWh/yr");
    expect(reply).toContain("76.0% of total consumption");
  });

  it("answers money questions from the calculated financial results", () => {
    const reply = generateDeterministicAssistantReply("What is the payback?", {
      ...preview,
      currency: "KES",
      capexMajor: 4_200_000,
      savingsYear1Major: 900_000,
      simplePaybackYears: 4.7,
      npvMajor: 3_100_000,
      irrPct: 19.4,
      lcoePerKwhMajor: 8.25,
    });
    expect(reply).toContain("Cost, savings and payback");
    expect(reply).toContain("KES 4,200,000");
    expect(reply).toContain("4.7 years");
    expect(reply).toContain("19.4%");
    expect(reply).toContain("recovers its cost in about 4.7 years");
  });

  it("says so plainly when the design does not pay for itself", () => {
    const reply = generateDeterministicAssistantReply("Is it worth it?", {
      ...preview,
      currency: "KES",
      capexMajor: 4_200_000,
      savingsYear1Major: 0,
      simplePaybackYears: null,
      npvMajor: -2_000_000,
    });
    expect(reply).toContain("does not pay for itself");
    expect(reply).toContain("not reached within the analysis period");
  });

  it("does not claim money figures the preview does not carry", () => {
    const reply = generateDeterministicAssistantReply("What does it cost?", preview);
    expect(reply).toContain("financial results are not part of this preview");
    expect(reply).not.toContain("KES");
  });

  it("emits only markup the chat can render", () => {
    const reply = generateDeterministicAssistantReply("Why import at night?", preview);
    expect(reply).not.toMatch(/^#+\s/m);
    expect(reply).not.toMatch(/(^|[^*])\*[^*\n]+\*([^*]|$)/m);
  });

  it("handles null preview gracefully", () => {
    const reply = generateDeterministicAssistantReply("Tell me about solar", null);
    expect(reply).toContain("No specific calculation run or studio preview was supplied");
    expect(reply).toContain("Solar generation powers real-time daytime site demand first");
  });
});
