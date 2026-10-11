import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), send: vi.fn() }));
vi.mock("@/db", () => ({ db: () => ({ execute: mocks.execute }) }));
vi.mock("@/lib/email/client", () => ({ sendEmail: mocks.send }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ RESEND_API_KEY: "test", EMAIL_FROM: "test@example.com" }) }));
import { notifyRecipient, consumeInvitation, invitationHash, notifyConfirmedUsers } from "./service";
const recipient = { email: "invite@example.com", account_id: null, has_organization: false, blocked: false };
beforeEach(() => { vi.resetAllMocks(); mocks.send.mockResolvedValue({ status: "sent", id: "delivery-test" }); });
it("notifies new users with a private account link even without open public signup", async () => {
  mocks.execute.mockResolvedValueOnce({ rows: [recipient] }).mockResolvedValueOnce({ rows: [{ id: "invite-id" }] }).mockResolvedValue({ rows: [] });
  expect(await notifyRecipient(recipient.email)).toBe("sent");
  const message = mocks.send.mock.calls[0][0];
  expect(message.html).toMatch(/\/auth\/invite#[a-f0-9]{64}/);
  expect(message.text).toContain("expires in 7 days");
  expect(message.html).toContain("cid:stimapulse-s-logo");
});
it("sends existing users without organizations to workspace setup without a second signup", async () => {
  mocks.execute.mockResolvedValueOnce({ rows: [{ ...recipient, account_id: "existing" }] }).mockResolvedValueOnce({ rows: [{ id: "invite-id" }] }).mockResolvedValue({ rows: [] });
  expect(await notifyRecipient(recipient.email)).toBe("sent");
  const message = mocks.send.mock.calls[0][0];
  expect(message.html).not.toContain("/auth/invite");
  expect(message.text).toContain("do not need a second account");
  expect(message.text).toContain("next=%2Fworkspace");
});
it.each([{ has_organization: true }, { blocked: true }])("skips users with organizations or pending erasure (%j)", async flags => {
  mocks.execute.mockResolvedValue({ rows: [{ ...recipient, ...flags }] });
  expect(await notifyRecipient(recipient.email)).toBe("skipped");
  expect(mocks.send).not.toHaveBeenCalled();
});
it("does not send when a concurrent operation or previous delivery owns the notification", async () => {
  mocks.execute.mockResolvedValueOnce({ rows: [recipient] }).mockResolvedValueOnce({ rows: [] });
  expect(await notifyRecipient(recipient.email)).toBe("skipped");
  expect(mocks.send).not.toHaveBeenCalled();
});
it("rejects malformed tokens without accessing the database", async () => {
  expect(invitationHash("not-a-token")).toBeNull();
  expect(await consumeInvitation("not-a-token", recipient.email)).toBe(false);
  expect(mocks.execute).not.toHaveBeenCalled();
});
it("records delivery failures without claiming a notification was sent", async () => {
  mocks.execute.mockResolvedValueOnce({ rows: [recipient] }).mockResolvedValueOnce({ rows: [{ id: "invite-id" }] }).mockResolvedValue({ rows: [] });
  mocks.send.mockRejectedValue(new Error("provider offline"));
  await expect(notifyRecipient(recipient.email)).rejects.toThrow("not delivered");
  expect(mocks.execute).toHaveBeenCalledTimes(3);
});
it("continues across a recipient failure and counts sent, skipped and failed accurately", async () => {
  mocks.execute
    .mockResolvedValueOnce({ rows: [{ email: "one@example.com" }, { email: "two@example.com" }, { email: "three@example.com" }] })
    .mockResolvedValueOnce({ rows: [recipient] }).mockResolvedValueOnce({ rows: [{ id: "invite-id" }] }).mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ ...recipient, has_organization: true }] })
    .mockRejectedValueOnce(new Error("database unavailable"));
  expect(await notifyConfirmedUsers()).toEqual({ sent: 1, skipped: 1, failed: 1 });
});
