vi.mock("@/lib/platform-audit", () => ({ recordPlatformAction: vi.fn().mockResolvedValue(undefined) }));
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), db: vi.fn(), cookies: vi.fn(), email: vi.fn(), notify: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/db", () => ({ db: mocks.db }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/email/client", () => ({ sendEmail: mocks.email }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ PUBLIC_REGISTRATIONS_ENABLED: false, APP_BASE_URL: "https://app.example" }) }));
vi.mock("@/features/access-invitations/service", () => ({ notifyRecipient: mocks.notify, notifyConfirmedUsers: vi.fn() }));
import { updatePlanAction, suspendOrgAction, reinstateOrgAction } from "./organizations/actions";
import { impersonateOrgAction, exitImpersonationAction } from "./directory/actions";
import { sendNewsletterAction } from "./newsletters/actions";
import { sendInviteAction } from "./invites/actions";
beforeEach(() => vi.resetAllMocks());
it.each([null, { user: { email: "ordinary@example.com" } }])("blocks unauthenticated and ordinary users before privileged side effects", async session => {
  mocks.session.mockResolvedValue({ data: session });
  await expect(updatePlanAction(new FormData())).rejects.toThrow();
  await expect(suspendOrgAction(new FormData())).rejects.toThrow();
  await expect(reinstateOrgAction(new FormData())).rejects.toThrow();
  await expect(impersonateOrgAction("target")).rejects.toThrow("Unauthorized");
  await expect(exitImpersonationAction()).rejects.toThrow("Unauthorized");
  expect(await sendNewsletterAction(new FormData())).toEqual({ error: "Unauthorized" });
  await expect(sendInviteAction("recipient@example.com")).rejects.toThrow("redirect");
  expect(mocks.db).not.toHaveBeenCalled();
  expect(mocks.cookies).not.toHaveBeenCalled();
  expect(mocks.email).not.toHaveBeenCalled();
  expect(mocks.notify).not.toHaveBeenCalled();
});

it("disables impersonation even for a recently signed-in verified superadmin and audits the refusal", async () => {
  const values = vi.fn();
  mocks.db.mockReturnValue({ insert: () => ({ values }) });
  mocks.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date() } } });
  await expect(impersonateOrgAction("target")).rejects.toThrow("Impersonation is unavailable");
  expect(mocks.cookies).not.toHaveBeenCalled();
  expect(values).toHaveBeenCalledWith({ authUserId: "admin", action: "admin.impersonation.failed", metadata: { reason: "failed" } });
});

it("permits an authorized private invitation while public registration stays closed", async () => {
  const values = vi.fn();
  mocks.db.mockReturnValue({ insert: () => ({ values }) });
  mocks.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date() } } });
  mocks.notify.mockResolvedValue("sent");
  await sendInviteAction("recipient@example.com");
  expect(mocks.notify).toHaveBeenCalledWith("recipient@example.com", true);
  expect(mocks.email).not.toHaveBeenCalled();

});

it("audits a signed-in non-admin privileged attempt", async () => {
  const values = vi.fn();
  mocks.db.mockReturnValue({ insert: () => ({ values }) });
  mocks.session.mockResolvedValue({ data: { user: { id: "intruder", email: "ordinary@example.com", emailVerified: true }, session: { createdAt: new Date() } } });
  const form = new FormData(); form.set("orgId", "00000000-0000-4000-8000-000000000001");
  await expect(suspendOrgAction(form)).rejects.toThrow("Unauthorized");
  expect(values).toHaveBeenCalledWith({ authUserId: "intruder", action: "admin.organization.suspend.denied", metadata: { reason: "not_admin" } });
});
