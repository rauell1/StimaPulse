import { beforeEach, expect, it, vi } from "vitest";
import { defaultDraft } from "@/features/workspace/plan-draft";

const mocks = vi.hoisted(() => ({ batch: vi.fn(), values: vi.fn(), deleted: vi.fn(), save: vi.fn(), calculate: vi.fn(), allowed: true, customerRows: [] as { id: string }[] }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: async () => ({ data: { user: { id: "planner" } } }) } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: async () => ({ organization: { id: "org" } }) }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: async () => ({ role: "planner" }) }));
vi.mock("@/lib/authz/policy", () => ({ can: () => mocks.allowed }));
vi.mock("@/features/workspace/scenario-actions", () => ({ saveScenarioAction: mocks.save, calculateScenarioAction: mocks.calculate }));
vi.mock("@/lib/tariffs/kplc-store", () => ({ loadKplcCatalog: async () => ({ profiles: [] }) }));
vi.mock("@/features/workspace/tariff-evidence-preset", () => ({ tariffEvidencePreset: () => null }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/customers/availability", () => ({ customersReady: async () => true }));
vi.mock("@/db", () => ({ db: () => ({
  insert: () => ({ values: mocks.values }),
  batch: mocks.batch,
  delete: () => ({ where: mocks.deleted }),
  select: () => ({ from: () => ({ where: () => ({ limit: async () => mocks.customerRows }) }) }),
}) }));
import { saveStudioProjectAction } from "./actions";

const draft = { ...defaultDraft(), measuredLoadKwByHour: new Array(24).fill(2), measuredLoadSource: "StimaPulse Studio load builder (commercial)", siteMaxPvKwp: 12.4, evChargerCount: 2 };

beforeEach(() => { mocks.allowed = true; mocks.customerRows = []; mocks.batch.mockReset(); mocks.values.mockReset(); mocks.deleted.mockReset(); mocks.save.mockReset(); });

it("creates the project and saves the design as its first assessment", async () => {
  mocks.save.mockImplementation(async () => { throw new Error("NEXT_REDIRECT"); });
  await expect(saveStudioProjectAction({ projectName: "Kisumu clinic", draft })).rejects.toThrow("NEXT_REDIRECT");
  const site = mocks.values.mock.calls[0][0];
  expect(site).toMatchObject({ organizationId: "org", name: "Kisumu clinic", countryCode: "KE", timezone: "Africa/Nairobi", solarEnabled: true, evChargingEnabled: true });
  const form: FormData = mocks.save.mock.calls[0][1];
  expect(form.get("siteId")).toBe(site.id);
  expect(form.get("name")).toBe("Design studio option");
  expect(JSON.parse(String(form.get("draft")))).toMatchObject({ siteMaxPvKwp: 12.4, measuredLoadKwByHour: draft.measuredLoadKwByHour });
  expect(mocks.deleted).not.toHaveBeenCalled();
});

it("asks for another name when the project name is taken", async () => {
  mocks.batch.mockRejectedValue(Object.assign(new Error("duplicate"), { cause: { code: "23505", constraint: "sites_org_name_unique" } }));
  const result = await saveStudioProjectAction({ projectName: "Taken", draft });
  expect(result.nameError).toContain("already exists");
  expect(mocks.save).not.toHaveBeenCalled();
});

it("asks for another name when Neon throws a direct NeonDbError on batch call", async () => {
  mocks.batch.mockRejectedValue(Object.assign(
    new Error('duplicate key value violates unique constraint "sites_org_name_unique"'),
    { code: "23505", constraint: "sites_org_name_unique" },
  ));
  const result = await saveStudioProjectAction({ projectName: "Taken Direct", draft });
  expect(result.nameError).toContain("already exists");
  expect(mocks.save).not.toHaveBeenCalled();
});

it("removes the new project when the assessment cannot be saved", async () => {
  mocks.save.mockResolvedValue({ error: "Review the energy inputs before calculating." });
  const result = await saveStudioProjectAction({ projectName: "Kisumu clinic", draft });
  expect(result.error).toBe("Review the energy inputs before calculating.");
  expect(mocks.deleted).toHaveBeenCalledOnce();
});

it("validates the name and keeps the permission gate", async () => {
  expect((await saveStudioProjectAction({ projectName: "  ", draft })).nameError).toBe("Name the project first.");
  mocks.allowed = false;
  expect((await saveStudioProjectAction({ projectName: "Kisumu clinic", draft })).error).toContain("permission");
  expect(mocks.batch).not.toHaveBeenCalled();
});

it("files the project under the customer the design was started for", async () => {
  const customerId = "33333333-3333-4333-8333-333333333333";
  mocks.save.mockImplementation(async () => { throw new Error("NEXT_REDIRECT"); });
  mocks.customerRows = [{ id: customerId }];
  await expect(saveStudioProjectAction({ projectName: "Kisumu clinic", draft, customerId })).rejects.toThrow("NEXT_REDIRECT");
  expect(mocks.values.mock.calls[0][0]).toMatchObject({ customerId });
});

it("refuses a customer that is not in the organization", async () => {
  mocks.customerRows = [];
  const result = await saveStudioProjectAction({ projectName: "Kisumu clinic", draft, customerId: "33333333-3333-4333-8333-333333333333" });
  expect(result.error).toBe("That customer was not found.");
  expect(mocks.batch).not.toHaveBeenCalled();
});

it("never confirms electricity prices on the planner's behalf", async () => {
  mocks.save.mockImplementation(async () => { throw new Error("NEXT_REDIRECT"); });
  // An old client may still send calculateImmediately; it is ignored.
  await expect(saveStudioProjectAction({ projectName: "Kisumu clinic", draft, calculateImmediately: true })).rejects.toThrow("NEXT_REDIRECT");
  expect(mocks.calculate).not.toHaveBeenCalled();
  const form: FormData = mocks.save.mock.calls[0][1];
  expect(form.get("tariffReviewed")).toBeNull();
});

it("opens the full assessment after saving when asked", async () => {
  mocks.save.mockImplementation(async () => { throw new Error("NEXT_REDIRECT"); });
  await expect(saveStudioProjectAction({ projectName: "Kisumu clinic", draft, continueTo: "assessment" })).rejects.toThrow("NEXT_REDIRECT");
  expect((mocks.save.mock.calls[0][1] as FormData).get("continueTo")).toBe("assessment");
});

it("updates existing scenario directly without creating a new site", async () => {
  mocks.save.mockImplementation(async () => { throw new Error("NEXT_REDIRECT"); });
  await expect(saveStudioProjectAction({
    projectName: "Updated Clinic",
    draft,
    existingScenarioId: "11111111-1111-4111-8111-111111111111",
    existingSiteId: "22222222-2222-4222-8222-222222222222",
  })).rejects.toThrow("NEXT_REDIRECT");
  expect(mocks.batch).not.toHaveBeenCalled();
  expect(mocks.save).toHaveBeenCalledOnce();
  const form: FormData = mocks.save.mock.calls[0][1];
  expect(form.get("scenarioId")).toBe("11111111-1111-4111-8111-111111111111");
  expect(form.get("siteId")).toBe("22222222-2222-4222-8222-222222222222");
  expect(form.get("name")).toBe("Updated Clinic");
});
