import { describe, expect, it } from "vitest";
import { canSeeCatalogTab, equipmentTabs } from "./equipment-tabs";

describe("equipment tabs", () => {
  it("lists all three tabs for owners and admins", () => {
    expect(equipmentTabs(true).map((tab) => tab.label)).toEqual([
      "Your equipment",
      "Catalog and prices",
      "Microinverter calculator",
    ]);
  });

  it("hides the catalog tab when not allowed, keeping routes unchanged", () => {
    expect(equipmentTabs(false).map((tab) => tab.href)).toEqual([
      "/workspace/equipment",
      "/workspace/microinverters",
    ]);
  });

  it("offers the catalog tab only to owners, admins and catalog operators", () => {
    expect(canSeeCatalogTab("owner")).toBe(true);
    expect(canSeeCatalogTab("admin")).toBe(true);
    expect(canSeeCatalogTab("member")).toBe(false);
    expect(canSeeCatalogTab("viewer")).toBe(false);
    expect(canSeeCatalogTab(undefined)).toBe(false);
    expect(canSeeCatalogTab("viewer", true)).toBe(true);
  });
});
