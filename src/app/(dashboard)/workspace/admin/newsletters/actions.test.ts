vi.mock("@/lib/platform-audit", () => ({ recordPlatformAction: vi.fn().mockResolvedValue(undefined) }));
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: async () => ({ data: { user: { id: "admin", email: "admin@example.com", emailVerified: true }, session: { createdAt: new Date() } } }) } }));
vi.mock("@/lib/admin", () => ({ isSuperAdmin: () => true }));
vi.mock("@/lib/email/client", () => ({ sendEmail: mocks.send }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("@/db", () => ({ db: () => ({ select: () => ({ from: () => ({ where: async () => [{ email: "one@example.com" }, { email: "two@example.com" }] }) }) }) }));
import { sendNewsletterAction } from "./actions";
function form() { const data = new FormData(); data.set("subject", "Test"); data.set("body", "Test"); data.set("target", "newsletter"); return data; }
beforeEach(() => vi.resetAllMocks());
it("reports only successful sends and surfaces partial failures", async () => {
  mocks.send.mockResolvedValueOnce({ status: "sent", id: "1" }).mockRejectedValueOnce(new Error("provider failure"));
  const result = await sendNewsletterAction(form());
  expect(result.count).toBe(1);
  expect(result.error).toContain("1 deliveries failed");
});
it("does not call skipped email a successful delivery", async () => {
  mocks.send.mockResolvedValue({ status: "skipped", reason: "not configured" });
  expect((await sendNewsletterAction(form())).count).toBe(0);
});
it("reports success when all messages were sent", async () => {
  mocks.send.mockResolvedValue({ status: "sent", id: "1" });
  expect(await sendNewsletterAction(form())).toEqual({ success: true, count: 2 });
});
