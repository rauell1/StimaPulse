import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import { bomToRfqLines } from "@/features/studio/bom-rfq";

const mocks = vi.hoisted(() => ({ role: "owner", owned: true, values: vi.fn(), batch: vi.fn() }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: async () => ({ authUserId: "planner", displayName: "Planner", organization: { id: "org", role: mocks.role, planTier: "pro", planExpiresAt: null } }) }));
vi.mock("@/db", () => ({ db: () => ({
  select: () => ({ from: () => ({ innerJoin: () => ({ where: () => ({ limit: async () => mocks.owned ? [{ id: "scenario", countryCode: "KE" }] : [] }) }) }) }),
  insert: () => ({ values: mocks.values }), batch: mocks.batch,
}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { createStudioTenderAction } from "./studio-tender";

const lines = bomToRfqLines(sizeSystem(DEFAULT_SIZING_REQUEST));
const scenarioId = "22222222-2222-4222-8222-222222222222";

beforeEach(() => { mocks.role = "owner"; mocks.owned = true; mocks.values.mockReset(); mocks.batch.mockReset(); });

it("creates a draft tender holding every selected BOM line", async () => {
  const result = await createStudioTenderAction({ scenarioId, title: "Clinic equipment tender", currency: "KES", lines });
  expect(result.error).toBeUndefined();
  expect(result.rfqId).toMatch(/^[0-9a-f-]{36}$/);
  const rfq = mocks.values.mock.calls[0][0];
  expect(rfq).toMatchObject({ organizationId: "org", scenarioId, title: "Clinic equipment tender", evaluationCurrency: "KES", createdBy: "planner" });
  expect(rfq.lines).toHaveLength(lines.length);
  expect(mocks.values.mock.calls[1][0]).toMatchObject({ action: "procurement.create", subjectId: result.rfqId });
  expect(mocks.batch).toHaveBeenCalledOnce();
});

it("refuses another organization's project option", async () => {
  mocks.owned = false;
  expect((await createStudioTenderAction({ scenarioId, title: "Tender", currency: "KES", lines })).error).toContain("not found");
  expect(mocks.batch).not.toHaveBeenCalled();
});

it("validates lines and keeps the permission gate", async () => {
  expect((await createStudioTenderAction({ scenarioId, title: "Tender", currency: "KES", lines: [] })).error).toContain("at least one");
  expect((await createStudioTenderAction({ scenarioId, title: "Tender", currency: "KES", lines: [lines[0], lines[0]] })).error).toContain("only be listed once");
  mocks.role = "viewer";
  expect((await createStudioTenderAction({ scenarioId, title: "Tender", currency: "KES", lines })).error).toBeTruthy();
  expect(mocks.batch).not.toHaveBeenCalled();
});
