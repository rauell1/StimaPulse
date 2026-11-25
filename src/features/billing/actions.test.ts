import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), activate: vi.fn(), review: vi.fn(), schedule: vi.fn(), actor: vi.fn(), audit: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: async () => ({ organization: { id: "00000000-0000-4000-8000-000000000001" } }) }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/lib/billing/service", () => ({ activatePlan: mocks.activate, reviewRequest: mocks.review }));
vi.mock("@/lib/billing/notifications", () => ({ schedulePlanNotifications: mocks.schedule }));
vi.mock("@/db", () => ({ db: () => ({ insert: () => ({ values: mocks.audit }) }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/legal/service", () => ({ LegalAcceptanceError: class extends Error {} }));
import { requestPlanAction, confirmPlanPaymentAction } from "./actions";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date() } } });
});
it("rejects new paid plan requests because all features are free", async () => {
  const form = new FormData(); form.set("requestedPlan", "pro"); form.set("orgId", "foreign"); form.set("email", "other@example.test");
  expect(await requestPlanAction({}, form)).toHaveProperty("error", "All StimaPulse workspace features are free. Paid plan requests are no longer available.");
  expect(mocks.activate).not.toHaveBeenCalled();
});
it("rejects paid activations before recording a payment", async () => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ orgId: "00000000-0000-4000-8000-000000000001", planTier: "pro", expiresAt: "2099-12-31", paymentReference: "M-PESA:ABC123", amount: "5000.25", currency: "KES", paymentConfirmed: "on" })) form.set(key, value);
  expect(await confirmPlanPaymentAction({}, form)).toHaveProperty("error", "Paid plan activations are retired. All workspace features are free.");
  expect(mocks.activate).not.toHaveBeenCalled();
  expect(mocks.schedule).not.toHaveBeenCalled();
});
it("requires fresh privileged identity before confirming payments", async () => {
  mocks.session.mockResolvedValue({ data: { user: { id: "user", email: "u@example.test", emailVerified: true }, session: { createdAt: new Date() } } });
  expect(await confirmPlanPaymentAction({}, new FormData())).toHaveProperty("error", "Unauthorized");
  expect(mocks.activate).not.toHaveBeenCalled();
  mocks.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date(Date.now() - 31 * 60000) } } });
  expect((await confirmPlanPaymentAction({}, new FormData())).error).toContain("sign in again");
  expect(mocks.activate).not.toHaveBeenCalled();
});
it("returns a stable retirement response without exposing private data or scheduling notices", async () => {
  const form = new FormData(); form.set("requestedPlan", "pro");
  expect(JSON.stringify(await requestPlanAction({}, form))).not.toContain("secret");
  expect(mocks.schedule).not.toHaveBeenCalled();
});
