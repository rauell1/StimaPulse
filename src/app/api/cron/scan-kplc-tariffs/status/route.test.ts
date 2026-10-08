import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/tariffs/kplc-status-store", () => ({ loadKplcStatus: mock.load }));
import { GET } from "./route";

describe("read-only cron status", () => {
  beforeEach(() => vi.resetAllMocks());
  it("returns global job JSON without caching or triggering a scan", async () => {
    mock.load.mockResolvedValueOnce({ job: "kplc-tariff-sync", status: "ok", healthy: true, tariffCount: 9 });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ job: "kplc-tariff-sync", healthy: true });
    expect(mock.load).toHaveBeenCalledTimes(1);
  });
  it("returns a non-success HTTP status when never run or storage is unavailable", async () => {
    mock.load.mockResolvedValueOnce({ job: "kplc-tariff-sync", status: "never_run", healthy: false });
    expect((await GET()).status).toBe(503);
    mock.load.mockRejectedValueOnce(new Error("DB credentials must not be exposed"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("credentials");
  });
});
