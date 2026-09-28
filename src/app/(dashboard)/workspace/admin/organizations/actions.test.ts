import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ session: vi.fn(), batch: vi.fn(), values: vi.fn(), set: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: m.session } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/db", () => ({ db: () => ({ update: () => ({ set: m.set }), insert: () => ({ values: m.values }), batch: m.batch }) }));
import { updatePlanAction, suspendOrgAction } from "./actions";
const orgId = "00000000-0000-4000-8000-000000000001";
function form(planTier = "pro") { const f = new FormData(); f.set("orgId", orgId); f.set("planTier", planTier); f.set("expiresAt", ""); return f; }
beforeEach(() => { vi.resetAllMocks(); m.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true } } }); m.set.mockReturnValue({ where: () => "update" }); m.values.mockReturnValue("audit"); });
it("batches the privileged update with its attributable audit event", async () => {
  await updatePlanAction(form());
  expect(m.batch).toHaveBeenCalledWith(["update", "audit"]);
  expect(m.values).toHaveBeenCalledWith(expect.objectContaining({ authUserId: "admin", organizationId: orgId, action: "admin.organization.plan" }));
});
it("rejects unknown plans before mutation", async () => {
  await expect(updatePlanAction(form("unlimited"))).rejects.toThrow();
  expect(m.batch).not.toHaveBeenCalled();
});
it("requires verified privileged identity", async () => {
  m.session.mockResolvedValue({ data: { user: { email: "royokola3@gmail.com", emailVerified: false } } });
  await expect(suspendOrgAction(form())).rejects.toThrow("Unauthorized");
  expect(m.batch).not.toHaveBeenCalled();
});
it("propagates transactional failures instead of claiming success", async () => {
  m.batch.mockRejectedValue(new Error("audit unavailable"));
  await expect(updatePlanAction(form())).rejects.toThrow("audit unavailable");
});
