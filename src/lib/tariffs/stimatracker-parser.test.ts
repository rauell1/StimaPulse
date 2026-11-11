import { describe, expect, it } from "vitest";
import { parseStimaTracker, parseStimaTrackerMonthly } from "./stimatracker-parser";
import { historicFixture, tariffFixture } from "./stimatracker-fixture";

const now = new Date("2026-10-08T06:00:00Z");
describe("complete trusted tariff import", () => {
  it("parses all nine classes and explicitly keeps older monthly charges dated", () => {
    const snapshot = parseStimaTracker(tariffFixture(), now);
    expect(snapshot.profiles).toHaveLength(9);
    expect(snapshot.profiles[6].structure.demandChargeMinorPerKwMonth).toBe(110000);
    expect(snapshot.profiles[6].structure.energyWindows[0].pricePerKwhMinor).toBe(672);
    expect(snapshot.profiles[0].approvalStatus).toBe("trusted_source");
    expect(snapshot.baseEffectiveFrom).toBe("2025-07-01");
    expect(snapshot.surchargesEffectiveFrom).toBe("2026-10-01");
    expect(snapshot.monthlyUpdated).toBe(false);
  });
  it("updates complete dated monthly charges and preserves fractional WRA precision", () => {
    const snapshot = parseStimaTracker(tariffFixture(true), now);
    expect(snapshot.surchargesEffectiveFrom).toBe("2026-10-01");
    expect(snapshot.monthlyUpdated).toBe(true);
    expect(snapshot.profiles[0].structure.surcharges?.warmaPerKwhMinor).toBe(1.5);
    expect(snapshot.profiles[0].structure.surcharges?.ferfaPerKwhMinor).toBe(118);
  });
  it("does not confuse changing layout or scan dates with changed prices", () => {
    const first = parseStimaTracker(tariffFixture(), now);
    const second = parseStimaTracker(tariffFixture().replace("12.14", "<strong>12.14</strong>"), new Date("2026-10-09T06:00:00Z"));
    expect(second.ratesHash).toBe(first.ratesHash);
  });
  it("refuses missing, duplicate or invalid prices and wrong demand units", () => {
    for (const html of [tariffFixture().replace("DC1 (Domestic)", "Unknown"),
      tariffFixture().replace("12.14", "NaN"), tariffFixture().replace("12.14", "-12.14"),
      tariffFixture().replace("12.14", "0"), tariffFixture().replace("6.72", "15.00"),
      tariffFixture().replace("per kVA", "per kW"), tariffFixture() + tariffFixture()]) {
      expect(() => parseStimaTracker(html, now)).toThrow();
    }
  });
  it("refuses ambiguous or future effective dates and date regressions", () => {
    expect(() => parseStimaTracker(tariffFixture().replace("July 2025", "July 2027"), now)).toThrow(/future/);
    expect(() => parseStimaTracker(tariffFixture().replace("July 2025", "unknown"), now)).toThrow(/date/);
    const previous = parseStimaTracker(tariffFixture(), now);
    expect(() => parseStimaTracker(tariffFixture().replace("July 2025", "July 2024"), now, previous)).toThrow(/regression/);
  });
  it("preserves newer monthly charges if absent and rejects incomplete monthly updates", () => {
    const previous = parseStimaTracker(tariffFixture(true), now);
    expect(parseStimaTracker(tariffFixture(), now, previous).surchargesEffectiveFrom).toBe("2026-10-01");
    expect(() => parseStimaTracker(tariffFixture(true).replace("<td>WARMA</td>", "<td>Unknown</td>"), now)).toThrow();
  });
});

describe("StimaTracker /historic monthly charges", () => {
  const now = new Date("2026-11-11T06:00:00Z");
  it("reads the newest month, even with unclosed cells", () => {
    expect(parseStimaTrackerMonthly(historicFixture(), now)).toEqual({
      period: "2026-10-01", fccPerKwhMinor: 322, ferfaPerKwhMinor: 87, infaPerKwhMinor: 48, warmaPerKwhMinor: 1,
    });
  });
  it("picks the newest row wherever it sits", () => {
    const rows: Array<[string, string, string, string, string]> = [["2026-09", "3.00", "1.14", "0.48", "0.01"], ["2026-10", "3.22", "0.87", "0.48", "0.01"]];
    expect(parseStimaTrackerMonthly(historicFixture(rows), now).period).toBe("2026-10-01");
  });
  it("fails closed on a missing table, a future month or an implausible value", () => {
    expect(() => parseStimaTrackerMonthly("<html>no table</html>", now)).toThrow();
    expect(() => parseStimaTrackerMonthly(historicFixture([["2026-12", "3.22", "0.87", "0.48", "0.01"]]), now)).toThrow(/future/);
    expect(() => parseStimaTrackerMonthly(historicFixture([["2026-10", "52.00", "0.87", "0.48", "0.01"]]), now)).toThrow();
  });
});

