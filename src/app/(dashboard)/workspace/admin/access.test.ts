vi.mock("@/lib/platform-audit", () => ({ recordPlatformAction: vi.fn().mockResolvedValue(undefined) }));
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), db: vi.fn(), cookies: vi.fn(), email: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/db", () => ({ db: mocks.db }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/email/client", () => ({ sendEmail: mocks.email }));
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
});

it("disables impersonation even for a verified superadmin", async () => {
  mocks.session.mockResolvedValue({ data: { user: { email: "royokola3@gmail.com", emailVerified: true } } });
  await expect(impersonateOrgAction("target")).rejects.toThrow("Impersonation is unavailable");
  expect(mocks.cookies).not.toHaveBeenCalled();
  expect(mocks.db).not.toHaveBeenCalled();
});
