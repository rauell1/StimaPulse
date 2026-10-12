import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), request: vi.fn(), activate: vi.fn(), review: vi.fn(), schedule: vi.fn(), actor: vi.fn(), audit: vi.fn(), legal: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: async () => ({ organization: { id: "00000000-0000-4000-8000-000000000001" } }) }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/lib/billing/service", () => ({ requestUpgrade: mocks.request, activatePlan: mocks.activate, reviewRequest: mocks.review }));
vi.mock("@/lib/billing/notifications", () => ({ schedulePlanNotifications: mocks.schedule }));
vi.mock("@/db", () => ({ db: () => ({ insert: () => ({ values: mocks.audit }) }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/legal/service", () => ({ requireCurrentLegalAcceptance: mocks.legal, LegalAcceptanceError: class extends Error {} }));
import { requestPlanAction, confirmPlanPaymentAction } from "./actions";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date() } } });
});
it("derives the requester organization and email from the session, not the form", async () => {
  const form = new FormData(); form.set("requestedPlan", "pro"); form.set("orgId", "foreign"); form.set("email", "other@example.test");
  expect(await requestPlanAction({}, form)).toHaveProperty("success");
  expect(mocks.request).toHaveBeenCalledWith({ id: "admin", email: "royokola3@gmail.com" }, "00000000-0000-4000-8000-000000000001", "pro");
  expect(mocks.activate).not.toHaveBeenCalled();
});
it("refuses requests from unverified sessions", async () => {
  mocks.session.mockResolvedValue({ data: { user: { id: "user", email: "u@example.test", emailVerified: false } } });
  expect(await requestPlanAction({}, new FormData())).toHaveProperty("error");
  expect(mocks.request).not.toHaveBeenCalled();
});
it("requires fresh privileged identity before confirming payments", async () => {
  mocks.session.mockResolvedValue({ data: { user: { id: "user", email: "u@example.test", emailVerified: true }, session: { createdAt: new Date() } } });
  expect(await confirmPlanPaymentAction({}, new FormData())).toHaveProperty("error", "Unauthorized");
  expect(mocks.activate).not.toHaveBeenCalled();
  mocks.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date(Date.now() - 31 * 60000) } } });
  expect((await confirmPlanPaymentAction({}, new FormData())).error).toContain("sign in again");
  expect(mocks.activate).not.toHaveBeenCalled();
});
it("does not expose database or provider details when a request fails", async () => {
  mocks.request.mockRejectedValue(new Error("secret database content"));
  const form = new FormData(); form.set("requestedPlan", "pro");
  expect(JSON.stringify(await requestPlanAction({}, form))).not.toContain("secret database");
  expect(mocks.schedule).not.toHaveBeenCalled();
});

it("does not request payment or send notices without current acceptance", async () => {
  mocks.legal.mockRejectedValue(new Error("Acceptance missing"));
  const form = new FormData(); form.set("requestedPlan", "pro");
  expect(await requestPlanAction({}, form)).toHaveProperty("error"); expect(mocks.request).not.toHaveBeenCalled(); expect(mocks.schedule).not.toHaveBeenCalled();
});
