import { describe, expect, it } from "vitest";
import { AVAILABLE_SYSTEMS, enabledSystemIds, hasEnergySystems, WATER_PUMPING_AVAILABLE } from "./systems";

describe("available systems", () => {
  it("hides water pumping while the solar journey is finished", () => {
    expect(WATER_PUMPING_AVAILABLE).toBe(false);
    expect(AVAILABLE_SYSTEMS.map((system) => system.id)).toEqual(["solarEnabled", "gridEnabled", "evChargingEnabled"]);
  });

  it("shows no water badge on an existing water project but keeps its energy systems", () => {
    const site = { solarEnabled: true, waterPumpingEnabled: true };
    expect(enabledSystemIds(site)).toEqual(["solarEnabled"]);
    expect(hasEnergySystems(site)).toBe(true);
  });
});
