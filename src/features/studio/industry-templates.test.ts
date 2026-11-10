import { describe, expect, it } from "vitest";
import { INDUSTRY_TEMPLATES } from "./industry-templates";

describe("industry templates", () => {
  it("provides 6 realistic commercial starter templates", () => {
    expect(INDUSTRY_TEMPLATES).toHaveLength(6);
    const ids = INDUSTRY_TEMPLATES.map((t) => t.id);
    expect(ids).toContain("hospital-50kw");
    expect(ids).toContain("school-20kw");
    expect(ids).toContain("tea-factory-100kw");
    expect(ids).toContain("petrol-station-15kw");
    expect(ids).toContain("packhouse-30kw");
    expect(ids).toContain("water-pumping-15kw");
  });

  it("ensures every template has 24 hourly values matching its peak load", () => {
    for (const t of INDUSTRY_TEMPLATES) {
      expect(t.kwByHour).toHaveLength(24);
      expect(Math.max(...t.kwByHour)).toBeLessThanOrEqual(t.peakKw);
      expect(Math.min(...t.kwByHour)).toBeGreaterThanOrEqual(0);
      expect(t.dailyKwh).toBeGreaterThan(0);
      expect(t.essentialKw).toBeLessThanOrEqual(t.peakKw);
    }
  });

  it("configures specific system architectures accurately", () => {
    const hospital = INDUSTRY_TEMPLATES.find((t) => t.id === "hospital-50kw")!;
    expect(hospital.architecture).toBe("hybrid");
    expect(hospital.backupHours).toBeGreaterThanOrEqual(4);

    const school = INDUSTRY_TEMPLATES.find((t) => t.id === "school-20kw")!;
    expect(school.architecture).toBe("grid-tied");
    expect(school.backupHours).toBe(0);

    const petrol = INDUSTRY_TEMPLATES.find((t) => t.id === "petrol-station-15kw")!;
    expect(petrol.ev?.chargerCount).toBe(2);
  });
});
