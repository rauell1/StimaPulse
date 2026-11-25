import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ activate: vi.fn(), schedule: vi.fn(), session: vi.fn(), batch: vi.fn(), values: vi.fn(), set: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: m.session } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/db", () => ({ db: () => ({ update: () => ({ set: m.set }), insert: () => ({ values: m.values }), batch: m.batch }) }));
vi.mock("@/lib/billing/service", () => ({ activatePlan: m.activate }));
vi.mock("@/lib/billing/notifications", () => ({ schedulePlanNotifications: m.schedule }));
import { updatePlanAction, suspendOrgAction } from "./actions";
const orgId = "00000000-0000-4000-8000-000000000001";
function form(planTier = "pro") { const f = new FormData(); f.set("orgId", orgId); f.set("planTier", planTier); f.set("expiresAt", "2099-12-31"); f.set("paymentReference", "M-PESA:ABC123"); f.set("amount", "5000.25"); f.set("currency", "KES"); f.set("paymentConfirmed", "on"); return f; }
beforeEach(() => { vi.resetAllMocks(); m.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date() } } }); m.set.mockReturnValue({ where: () => "update" }); m.values.mockReturnValue("audit"); });
it("batches the privileged update with its attributable audit event", async () => {
  await suspendOrgAction(form());
  expect(m.batch).toHaveBeenCalledWith(["update", "audit"]);
  expect(m.values).toHaveBeenCalledWith(expect.objectContaining({ authUserId: "admin", organizationId: orgId, action: "admin.organization.suspend" }));
});
it("rejects paid plan activation before mutation", async () => {
  await expect(updatePlanAction(form())).rejects.toThrow("Paid plan activations are retired");
  expect(m.activate).not.toHaveBeenCalled();
  expect(m.schedule).not.toHaveBeenCalled();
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
it("propagates transactional failures and records the failed attempt separately", async () => {
  m.activate.mockRejectedValue(new Error("audit unavailable"));
  await expect(updatePlanAction(form("free"))).rejects.toThrow("audit unavailable");
  expect(m.values).toHaveBeenLastCalledWith({ authUserId: "admin", action: "admin.organization.plan.failed", metadata: { reason: "failed" } });
});
it("requires a recent sign-in and audits the refusal without mutating", async () => {
  m.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true },
    session: { createdAt: new Date(Date.now() - 31 * 60 * 1000) } } });
  await expect(suspendOrgAction(form())).rejects.toThrow("sign in again");
  expect(m.batch).not.toHaveBeenCalled();
  expect(m.values).toHaveBeenCalledWith({ authUserId: "admin", action: "admin.organization.suspend.denied", metadata: { reason: "reauthentication_required" } });
});

it("allows only a free-tier reset through the atomic service", async () => {
  await updatePlanAction(form("free"));
  expect(m.activate).toHaveBeenCalledWith(expect.objectContaining({ orgId, planTier: "free", amountMinor: null }), "admin");
  expect(m.schedule).toHaveBeenCalledOnce();
});
it("refuses unconfirmed payments before activation", async () => {
  const data = form(); data.delete("paymentConfirmed");
  await expect(updatePlanAction(data)).rejects.toThrow("Confirm");
  expect(m.activate).not.toHaveBeenCalled();
});
