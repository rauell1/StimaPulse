import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), notify: vi.fn(), bulk: vi.fn(), revoke: vi.fn(), audit: vi.fn(), denial: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/lib/platform-audit", () => ({ recordPlatformAction: mocks.audit }));
vi.mock("@/lib/privileged-access", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/privileged-access")>(), recordPrivilegedDenial: mocks.denial }));
vi.mock("@/features/access-invitations/service", () => ({ notifyRecipient: mocks.notify, notifyConfirmedUsers: mocks.bulk, revokeInvitation: mocks.revoke }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: () => { throw new Error("NEXT_REDIRECT"); },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
  },
}));
import { notifyAccessAction, revokeAccessAction } from "./actions";
function form(scope: string, email?: string) { const data = new FormData(); data.set("scope", scope); if (email !== undefined) data.set("email", email); return data; }
beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ data: { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date() } } });
  mocks.audit.mockResolvedValue(undefined);
});
it("sends one selected email without broadening the audience", async () => {
  mocks.notify.mockResolvedValue("sent");
  expect((await notifyAccessAction({}, form("single", "person@example.com"))).message).toContain("1 notification");
  expect(mocks.notify).toHaveBeenCalledWith("person@example.com", true);
  expect(mocks.bulk).not.toHaveBeenCalled();
  const metadata = mocks.audit.mock.calls[0][2];
  expect(metadata.recipientHash).toMatch(/^[a-f0-9]{64}$/);
  expect(JSON.stringify(metadata)).not.toContain("person@example.com");
});
it("does not interpret a blank or malformed direct invitation as a bulk send", async () => {
  expect((await notifyAccessAction({}, form("single", ""))).error).toContain("email");
  expect((await notifyAccessAction({}, form("invalid"))).error).toBeTruthy();
  expect(mocks.notify).not.toHaveBeenCalled();
  expect(mocks.bulk).not.toHaveBeenCalled();
});
it("requires an explicit bulk action and audits delivery totals", async () => {
  mocks.bulk.mockResolvedValue({ sent: 2, skipped: 1, failed: 0 });
  expect((await notifyAccessAction({}, form("bulk"))).message).toContain("2 notification");
  expect(mocks.audit).toHaveBeenLastCalledWith("admin", "admin.access-notifications.completed", { sent: 2, skipped: 1, failed: 0 });
});
it("revokes without sending email and reports whether the link was invalidated", async () => {
  mocks.revoke.mockResolvedValue(true);
  expect((await revokeAccessAction({}, form("single", "person@example.com"))).message).toContain("revoked");
  expect(mocks.revoke).toHaveBeenCalledWith("person@example.com");
  expect(mocks.notify).not.toHaveBeenCalled();
  expect(mocks.bulk).not.toHaveBeenCalled();
});
it.each([null, { user: { id: "ordinary", email: "ordinary@example.com", emailVerified: true }, session: { createdAt: new Date() } }, { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: false }, session: { createdAt: new Date() } }, { user: { id: "admin", email: "royokola3@gmail.com", emailVerified: true }, session: { createdAt: new Date(0) } }])("blocks untrusted or stale sessions before notifications or revocation (%j)", async session => {
  mocks.session.mockResolvedValue({ data: session });
  if (session?.user.emailVerified && session.user.id === "admin") {
    expect((await notifyAccessAction({}, form("bulk"))).error).toContain("Sign out and sign in again");
    expect((await revokeAccessAction({}, form("single", "person@example.com"))).error).toContain("Sign out and sign in again");
  } else {
    await expect(notifyAccessAction({}, form("bulk"))).rejects.toThrow("NEXT_REDIRECT");
    await expect(revokeAccessAction({}, form("single", "person@example.com"))).rejects.toThrow("NEXT_REDIRECT");
  }
  expect(mocks.notify).not.toHaveBeenCalled();
  expect(mocks.bulk).not.toHaveBeenCalled();
  expect(mocks.revoke).not.toHaveBeenCalled();
});
