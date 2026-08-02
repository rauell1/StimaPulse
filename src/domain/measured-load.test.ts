import { describe, expect, it } from "vitest";
import { parseMeasuredLoadCsv } from "./measured-load";

describe("parseMeasuredLoadCsv", () => {
  it("creates an hourly profile from timezone-explicit interval power data", () => {
    const rows = ["timestamp,power_kw"];
    for (let hour = 0; hour < 24; hour += 1) rows.push(`2026-01-01T${String(hour).padStart(2, "0")}:00:00Z,${hour + 1}`);
    const result = parseMeasuredLoadCsv(rows.join("\n"));
    expect(result.intervalMinutes).toBe(60);
    expect(result.hourlyKw).toHaveLength(24);
    expect(result.dailyKwh).toBe(300);
    expect(result.peakKw).toBe(24);
  });

  it("rejects timestamps without timezone and discontinuous readings", () => {
    expect(() => parseMeasuredLoadCsv("timestamp,power_kw\n2026-01-01T00:00,1\n2026-01-01T01:00,1")).toThrow(/timezone/);
    expect(() => parseMeasuredLoadCsv("timestamp,power_kw\n2026-01-01T00:00:00Z,1\n2026-01-01T02:00:00Z,1")).toThrow(/15, 30, or 60-minute/);
  });
});
