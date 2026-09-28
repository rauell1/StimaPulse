import { afterEach, beforeEach, expect, it, vi } from "vitest";
const execute = vi.hoisted(() => vi.fn());
vi.mock("@/db", () => ({ db: () => ({ execute }) }));
import { GET } from "./route";
const secret = "operations-test-secret-123456789";
const request = (value = secret) => new Request("https://test/api/operations/status", { headers: { authorization: `Bearer ${value}` } });
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("CRON_SECRET", secret); });
afterEach(() => vi.unstubAllEnvs());
it("rejects unauthenticated monitors without accessing tenant data", async () => {
  expect((await GET(request("wrong"))).status).toBe(401);
  expect(execute).not.toHaveBeenCalled();
});
it("fails closed when monitoring credentials are absent", async () => {
  vi.stubEnv("CRON_SECRET", "");
  expect((await GET(request())).status).toBe(503);
  expect(execute).not.toHaveBeenCalled();
});
it("reports an overdue scan as actionable without returning document contents", async () => {
  execute.mockResolvedValue({ rows: [{ overdue_scans: 1, recent_failed_scans: 0, interrupted_analyses: 0, recent_failed_analyses: 0 }] });
  const response = await GET(request());
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect((await response.json()).status).toBe("attention_required");
});
it("does not claim scanner availability from an empty queue", async () => {
  execute.mockResolvedValue({ rows: [{ overdue_scans: 0, recent_failed_scans: 0, interrupted_analyses: 0, recent_failed_analyses: 0 }] });
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect((await response.json()).scannerAvailability).toContain("does not prove");
});
it("does not leak dependency errors", async () => {
  execute.mockRejectedValue(new Error("postgres://secret:password@host"));
  const response = await GET(request());
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("password");
});
