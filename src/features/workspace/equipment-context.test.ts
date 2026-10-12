import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";
import { defaultDraft, draftToPreviewInputs } from "./plan-draft";
const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("./sizing-catalog-source", () => ({ loadSizingCatalog: mocks.load }));
import { draftWithSavedEquipment, reportEquipmentFreshness, resolveWorkspaceEquipment } from "./equipment-context";
beforeEach(() => { vi.clearAllMocks(); mocks.load.mockResolvedValue(DEFAULT_SIZING_CATALOG); });
it("resolves a project using the selected private model in its workspace and market", async () => {
  const inverter = { ...DEFAULT_SIZING_CATALOG.inverters[0]!, id: "private-fixture", brand: "External manufacturer" };
  mocks.load.mockResolvedValue({ ...DEFAULT_SIZING_CATALOG, inverters: [...DEFAULT_SIZING_CATALOG.inverters, inverter] });
  const result = await resolveWorkspaceEquipment({ ...defaultDraft(), selectedInverterId: inverter.id }, "workspace-id");
  expect(result.inverterAcKw).toBeGreaterThan(0);
  expect(mocks.load).toHaveBeenCalledWith("workspace-id", "KE");
});
it("keeps a saved report readable when live pricing is unavailable", async () => {
  mocks.load.mockRejectedValue(new Error("invalid current equipment"));
  expect(await reportEquipmentFreshness("workspace-id", "UG", new Date("2026-10-10"))).toEqual({ unavailable: true, editedAt: null, changed: false });
  expect(mocks.load).toHaveBeenCalledWith("workspace-id", "UG");
});
it("compares the regional catalog edit date without recalculating a historical report", async () => {
  mocks.load.mockResolvedValue({ ...DEFAULT_SIZING_CATALOG, governance: { ...DEFAULT_SIZING_CATALOG.governance, operatorEditedAt: "2026-10-12T10:00:00Z" } });
  expect((await reportEquipmentFreshness("workspace-id", "KE", new Date("2026-10-10"))).changed).toBe(true);
  expect((await reportEquipmentFreshness("workspace-id", "KE", new Date("2026-10-13"))).changed).toBe(false);
});
it("honors manual charge/discharge inputs independently of an unrelated catalog recommendation", () => {
  const catalog = { ...DEFAULT_SIZING_CATALOG, batteries: DEFAULT_SIZING_CATALOG.batteries.map(battery => ({ ...battery, maxChargeCurrentA: 1, roundTripEfficiencyFrac: 0.6 })) };
  const inputs = draftToPreviewInputs({ ...defaultDraft(), autoSize: false, batteryPowerKw: 40, batteryKwh: 80 }, { catalog });
  expect(inputs.battery.maxChargeKw).toBe(40);
  expect(inputs.battery.maxDischargeKw).toBe(40);
  expect(inputs.battery.roundTripEffFrac).toBe(0.92);
});

it("uses saved equipment for progress even if the current catalog cannot be loaded", () => {
  mocks.load.mockRejectedValue(new Error("live catalog unavailable"));
  const inputs = draftToPreviewInputs(defaultDraft());
  const draft = draftWithSavedEquipment({ ...defaultDraft(), pvKwp: 999 }, inputs);
  expect(draft.pvKwp).toBe(inputs.pv.dcKwp); expect(draft.inverterAcKw).toBe(inputs.inverter.acKw);
  expect(mocks.load).not.toHaveBeenCalled();
});
