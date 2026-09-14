import { describe, expect, it } from "vitest";
import { parseWaterRecord, summarizeWaterRecord } from "./workflow-engine";
import { csvCell, waterRecordCsv } from "./workflow-export";

const camera = { staticLevel: "6.7", probeDepth: "123", clarity: "Suspended particles", intervals: [] };
const equipment = { pumpModel: "Candidate", flow: 10, head: 65, motorKw: 4, motorCurrent: 10, motorPhase: "3", controllerModel: "Candidate controller", controllerKw: 4, controllerCurrent: 12, controllerPhase: "3", curve: [{ flow: 5, head: 90 }, { flow: 15, head: 50 }] };
const solar = { module: "Candidate module", controller: "Candidate", moduleW: 400, coldVoc: 50, hotVmp: 30, coldVmp: 42, isc: 12, series: 10, parallel: 1, dcMax: 600, mpptMin: 200, mpptMax: 500, inputCurrent: 15 };
const quote = { currency: "KES", supplierReference: "Current supplier quotation", validUntil: "2027-01-01", lines: [{ description: "Pipe", unit: "m", quantity: 2.5, rate: 10.25, tax: 16, supply: "new" }] };
const testReport = { staticLevel: 10, pumping: [{ minute: 0, level: 15, flow: 5 }, { minute: 60, level: 20, flow: 5 }], recovery: [{ minute: 10, level: 12 }] };
function evaluate(kind: string, input: unknown) { return summarizeWaterRecord(kind, parseWaterRecord(kind, input)); }

describe("source-informed water records", () => {
  it("calculates observed column without inferring a safe yield", () => {
    const result = evaluate("camera", camera);
    expect(result.metrics[0].value).toBe("116.30 m");
    expect(result.warnings).toContain("Water column is not a sustainable-yield assessment.");
  });
  it("does not coerce missing values to zero or accept booleans", () => {
    for (const value of ["", null, true, [], Infinity]) expect(() => evaluate("camera", { ...camera, probeDepth: value })).toThrow();
    expect(parseWaterRecord("camera", camera).equipment).toBeUndefined();
  });
  it("rejects unknown payload fields and unsafe evidence URLs", () => {
    expect(() => evaluate("camera", { ...camera, organizationId: "other" })).toThrow();
    expect(() => evaluate("camera", { ...camera, sourceUrl: "javascript:alert(1)" })).toThrow();
  });
  it("validates depth intervals and probe limits", () => {
    expect(() => evaluate("camera", { ...camera, intervals: [{ from: 30, to: 20, condition: "clear" }] })).toThrow(/Interval/);
    expect(() => evaluate("camera", { ...camera, intervals: [{ from: 30, to: 140, condition: "clear" }] })).toThrow(/probe/);
    expect(() => evaluate("camera", { ...camera, probeDepth: 5 })).toThrow(/shallower/);
  });
  it("calculates pumping drawdown, specific capacity and recovery from measurements", () => {
    const result = evaluate("test-series", testReport);
    expect(result.metrics.map((metric) => metric.value)).toEqual(["10.00 m", "0.500 m³/h/m", "2.00 m", "80.00%"]);
  });
  it("rejects out-of-order observations and uncredited yield recommendations", () => {
    expect(() => evaluate("test-series", { ...testReport, pumping: [...testReport.pumping].reverse() })).toThrow(/minutes/);
    expect(() => evaluate("test-series", { ...testReport, designYield: 4 })).toThrow(/author/);
    expect(() => evaluate("test-series", { ...testReport, maxHours: 25, recommendationBy: "Engineer" })).toThrow();
  });
  it("warns when water reaches the intake and preserves anomalous recovery for review", () => {
    const result = evaluate("test-series", { ...testReport, intakeDepth: 19, recovery: [{ minute: 1, level: 21 }] });
    expect(result.warnings.join(" ")).toMatch(/intake/);
    expect(result.warnings.join(" ")).toMatch(/deeper/);
  });
  it("interpolates only inside a supplied manufacturer curve", () => {
    expect(evaluate("equipment", equipment).metrics[0].value).toBe("70.00 m");
    expect(evaluate("equipment", { ...equipment, flow: 20 }).warnings.join(" ")).toMatch(/outside/);
    expect(evaluate("equipment", { ...equipment, flow: 20 }).metrics).toHaveLength(0);
    expect(() => evaluate("equipment", { ...equipment, curve: [{ flow: 5, head: 90 }, { flow: 5, head: 70 }] })).toThrow(/distinct/);
  });
  it("flags insufficient head and controller phase/current/power mismatches", () => {
    const result = evaluate("equipment", { ...equipment, head: 80, controllerKw: 2, controllerCurrent: 5, controllerPhase: "1" });
    expect(result.warnings).toHaveLength(5);
  });
  it("checks solar string operating and absolute limits", () => {
    expect(evaluate("solarization", solar).metrics[0].value).toBe("4.00 kWp");
    const result = evaluate("solarization", { ...solar, dcMax: 500, parallel: 2 });
    expect(result.warnings.join(" ")).toMatch(/maximum DC/);
    expect(result.warnings.join(" ")).toMatch(/current exceeds/);
    expect(() => evaluate("solarization", { ...solar, series: 2.5 })).toThrow(/whole/);
    expect(() => evaluate("solarization", { ...solar, mpptMin: 510 })).toThrow(/ordered/);
  });
  it("rounds each quantity/rate extension and tax in exact minor units", () => {
    expect(evaluate("quotation", quote).metrics.map((metric) => metric.value)).toEqual(["KES 25.63", "KES 4.10", "KES 29.73"]);
  });
  it("retains reused/excluded materials without charging them", () => {
    const lines = [...quote.lines, { ...quote.lines[0], rate: 500000, supply: "reuse" }, { ...quote.lines[0], rate: 500000, supply: "excluded" }];
    expect(evaluate("quotation", { ...quote, lines }).metrics[2].value).toBe("KES 29.73");
    expect(() => evaluate("quotation", { ...quote, lines: [{ ...quote.lines[0], rate: 10.255 }] })).toThrow(/decimal/);
    expect(() => evaluate("quotation", { ...quote, lines: Array.from({ length: 101 }, () => quote.lines[0]) })).toThrow();
  });
  it("requires acceptance evidence for completed work and a warranty claim reference", () => {
    const service = { jobReference: "Job 1", status: "completed", technician: "Technician", claimStatus: "not-requested", components: [] };
    expect(() => evaluate("service", service)).toThrow(/acceptance/);
    expect(() => evaluate("service", { ...service, acceptance: "Flow tested", claimStatus: "approved" })).toThrow(/claim reference/);
    expect(() => evaluate("service", { ...service, acceptance: "Flow tested" })).not.toThrow();
  });
  it("escapes CSV formula injection and preserves quotes and line breaks", () => {
    expect(csvCell("=SUM(A1:A2)")).toBe('"\'=SUM(A1:A2)"');
    expect(csvCell('a "quote"')).toBe('"a ""quote"""');
    const csv = waterRecordCsv("quotation", parseWaterRecord("quotation", quote));
    expect(csv).toContain('"Unit rate"');
    expect(csv).toContain('"10.25"');
  });
});
