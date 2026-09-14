import { describe, expect, it } from "vitest";
import {
  COMMERCIAL_22KW_FLEET_HUB,
  COMMERCIAL_LOGISTICS_EV_FLEET,
  EV_FLEET_PRESETS,
  getEvPresetById,
  ROAM_POINT_6KW_MICRO_HUB,
  fleetPlanSchema,
  scheduleFleetCharging,
} from "./mobility";

describe("scheduleFleetCharging with Roam Point 6 kW micro-hub", () => {
  it("validates the Roam Point 6 kW micro-hub schema", () => {
    const validated = fleetPlanSchema.parse(ROAM_POINT_6KW_MICRO_HUB);
    expect(validated.siteLimitKw).toBe(6.0);
    expect(validated.chargers[0]?.powerKw).toBe(6.0);
    expect(validated.vehicles.length).toBe(7);
  });

  it("schedules motorcycle fleet charging without exceeding the 6 kW site capacity", () => {
    const result = scheduleFleetCharging(ROAM_POINT_6KW_MICRO_HUB);
    expect(result.peakKw).toBeLessThanOrEqual(6.0);
    expect(result.vehicles.length).toBe(7);

    // Verify all boda boda batteries receive charge
    for (const v of result.vehicles) {
      expect(v.deliveredKwh).toBeGreaterThan(0);
      expect(v.departureSocFrac).toBeGreaterThan(0.5);
    }
  });

  it("correctly schedules commercial 22 kW hub within site limit", () => {
    const result = scheduleFleetCharging(COMMERCIAL_22KW_FLEET_HUB);
    expect(result.peakKw).toBeLessThanOrEqual(22.0);
    expect(result.vehicles.length).toBe(3);
    for (const v of result.vehicles) {
      expect(v.deliveredKwh).toBeGreaterThan(0);
    }
  });

  it("correctly schedules 44 kW commercial logistics fleet within site limit", () => {
    const result = scheduleFleetCharging(COMMERCIAL_LOGISTICS_EV_FLEET);
    expect(result.peakKw).toBeLessThanOrEqual(44.0);
    expect(result.vehicles.length).toBe(4);
    for (const v of result.vehicles) {
      expect(v.deliveredKwh).toBeGreaterThan(0);
      expect(v.departureSocFrac).toBeGreaterThanOrEqual(0.75);
    }
  });

  it("validates EV_FLEET_PRESETS registry and lookup", () => {
    expect(EV_FLEET_PRESETS.length).toBe(3);
    const boda = getEvPresetById("roam-point-6kw-micro-hub");
    expect(boda).toBeDefined();
    expect(boda?.chargerPowerKw).toBe(6.0);

    const logistics = getEvPresetById("commercial-logistics-44kw");
    expect(logistics).toBeDefined();
    expect(logistics?.chargerCount).toBe(2);

    expect(getEvPresetById("non-existent")).toBeUndefined();
  });
});
