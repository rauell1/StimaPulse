import { describe, expect, it } from "vitest";
import { auditActionLabel, tariffRateMajorFromRecord } from "./market-data";

describe("tariffRateMajorFromRecord", () => {
  it("parses a plain numeric rate", () => {
    expect(tariffRateMajorFromRecord({ payload: { value: "32.5" } })).toBe(32.5);
  });

  it("parses a rate with a currency prefix", () => {
    expect(tariffRateMajorFromRecord({ payload: { value: "KES 32.50" } })).toBe(32.5);
    expect(tariffRateMajorFromRecord({ payload: { value: "NGN 245" } })).toBe(245);
  });

  it("parses a fractional rate", () => {
    expect(tariffRateMajorFromRecord({ payload: { value: "0.8" } })).toBe(0.8);
  });

  it("returns null for zero, empty and non-numeric values", () => {
    expect(tariffRateMajorFromRecord({ payload: { value: "0" } })).toBeNull();
    expect(tariffRateMajorFromRecord({ payload: { value: "" } })).toBeNull();
    expect(tariffRateMajorFromRecord({ payload: { value: "not a number" } })).toBeNull();
  });

  it("returns null when the payload has no value", () => {
    expect(tariffRateMajorFromRecord({ payload: {} })).toBeNull();
    expect(tariffRateMajorFromRecord({ payload: { value: 32.5 } })).toBeNull();
  });
});

describe("auditActionLabel", () => {
  it("maps the known audit verbs to human labels across every subject", () => {
    expect(auditActionLabel("market-data.submit")).toBe("Submitted for review");
    expect(auditActionLabel("market-data.reject")).toBe("Rejected");
    expect(auditActionLabel("market-data.resubmit")).toBe("Resubmitted");
    expect(auditActionLabel("market-data.approve")).toBe("Approved");
    expect(auditActionLabel("market-data.delete")).toBe("Deleted");
    expect(auditActionLabel("fleet.create")).toBe("Created");
    expect(auditActionLabel("finance.delete")).toBe("Deleted");
    expect(auditActionLabel("procurement.update")).toBe("Updated");
    expect(auditActionLabel("telemetry.create")).toBe("Created");
    expect(auditActionLabel("optimization.request")).toBe("Requested");
    expect(auditActionLabel("optimization.start")).toBe("Started");
    expect(auditActionLabel("optimization.succeed")).toBe("Succeeded");
    expect(auditActionLabel("optimization.fail")).toBe("Failed");
    expect(auditActionLabel("optimization.cancel")).toBe("Cancelled");
  });

  it("prettifies unknown actions instead of failing", () => {
    expect(auditActionLabel("market-data.export")).toBe("export");
    expect(auditActionLabel("weird-action")).toBe("weird action");
  });
});
