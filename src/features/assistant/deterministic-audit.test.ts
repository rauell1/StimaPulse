import { describe, expect, it } from "vitest";
import { generateDeterministicAssistantReply } from "./deterministic-audit";
import type { PreviewAssistantContext } from "./assistant-chat";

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

  it("handles null preview gracefully", () => {
    const reply = generateDeterministicAssistantReply("Tell me about solar", null);
    expect(reply).toContain("No specific calculation run or studio preview was supplied");
    expect(reply).toContain("Solar generation powers real-time daytime site demand first");
  });
});
