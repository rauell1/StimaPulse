import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ monitor: vi.fn(), secret: "test-secret-at-least-16" }));
vi.mock("@/lib/operations/alerts", () => ({ monitorOperations: mocks.monitor }));
vi.mock("@/lib/config/runtime", () => ({ runtimeConfig: () => ({ CRON_SECRET: mocks.secret }) }));
import { GET, POST } from "./route";
const request = (token = mocks.secret) => new Request("https://example.test/api/cron/monitor-operations", { headers: { Authorization: `Bearer ${token}` } });
beforeEach(() => { vi.resetAllMocks(); mocks.secret = "test-secret-at-least-16"; mocks.monitor.mockResolvedValue({ status: "attention_required", notifications: { sent: 2, failed: 0 } }); });
it("blocks unauthorized requests before monitoring or sending", async () => {
  expect((await GET(request("wrong"))).status).toBe(401);
  expect(mocks.monitor).not.toHaveBeenCalled();
  mocks.secret = "";
  expect((await GET(request())).status).toBe(503);
});
it("accepts scheduled GET and POST and treats a notified incident as a completed check", async () => {
  expect((await GET(request())).status).toBe(200);
  expect((await POST(request())).status).toBe(200);
});
it("allows an authenticated test run without accepting arbitrary recipients", async () => {
  const r = new Request(`${request().url}?test=1&to=evil@example.com`, { headers: request().headers });
  expect((await POST(r)).status).toBe(200);
  expect(mocks.monitor).toHaveBeenCalledWith({ test: true });
});
it("reports delivery and configuration failures with no internal details", async () => {
  mocks.monitor.mockResolvedValue({ notifications: { failed: 1 } });
  expect((await GET(request())).status).toBe(503);
  mocks.monitor.mockRejectedValue(new Error("secret internal details"));
  const response = await GET(request());
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("secret internal");
});
