import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ secret: undefined as string | undefined, sync: vi.fn() }));
vi.mock("@/lib/config/runtime", () => ({ runtimeConfig: () => ({ CRON_SECRET: mocks.secret }) }));
vi.mock("@/lib/tariffs/kplc-sync", () => ({ syncKplcTariffs: mocks.sync }));
vi.mock("@/lib/tariffs/kplc-store", () => ({ kplcSyncStore: {} }));
import { GET } from "./route";

describe("tariff scan authorization and failures", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.secret = undefined; });
  it("refuses unconfigured and unauthorized scans before fetching", async () => {
    expect((await GET(new Request("https://example.test"))).status).toBe(503);
    mocks.secret = "test-secret-at-least-sixteen";
    expect((await GET(new Request("https://example.test"))).status).toBe(401);
    expect(mocks.sync).not.toHaveBeenCalled();
  });
  it("returns identifiable JSON failure instead of a false-success page", async () => {
    mocks.secret = "test-secret-at-least-sixteen";
    mocks.sync.mockRejectedValueOnce(new Error("Forbidden"));
    const response = await GET(new Request("https://example.test", { headers: { Authorization: `Bearer ${mocks.secret}` } }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ job: "kplc-tariff-sync", status: "failed" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
  it("accepts the bearer secret and returns successful job proof", async () => {
    mocks.secret = "test-secret-at-least-sixteen";
    mocks.sync.mockResolvedValueOnce({ job: "kplc-tariff-sync", status: "ok", runId: "test-run" });
    const response = await GET(new Request("https://example.test", { headers: { Authorization: `Bearer ${mocks.secret}` } }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ job: "kplc-tariff-sync", status: "ok" });
  });
});
