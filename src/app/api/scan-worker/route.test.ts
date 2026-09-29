import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ stranded: vi.fn(), execute: vi.fn(), heartbeat: vi.fn(), claim: vi.fn(), owned: vi.fn(), finish: vi.fn(), get: vi.fn(), after: vi.fn(), analysis: vi.fn() }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ MALWARE_SCAN_WORKER_TOKEN: "a".repeat(64) }) }));
vi.mock("@/lib/jobs/malware-scan", async original => ({ ...await original<typeof import("@/lib/jobs/malware-scan")>(), claimScan: mocks.claim, ownedScan: mocks.owned, finishScan: mocks.finish }));
vi.mock("@vercel/blob", () => ({ get: mocks.get }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/jobs/document-analysis", () => ({ claimDocumentAnalysis: mocks.analysis, claimStrandedAnalysis: mocks.stranded, executeDocumentAnalysis: mocks.execute }));
vi.mock("@/lib/operations/heartbeat-store", () => ({ recordHeartbeat: mocks.heartbeat }));
import { GET, POST } from "./route";
const assetId = "00000000-0000-4000-8000-000000000001";
const attemptId = "00000000-0000-4000-8000-000000000002";
const auth = { authorization: `Bearer ${"a".repeat(64)}` };
const post = (data: unknown, headers = auth) => new Request("https://example.test/api/scan-worker", { method: "POST", headers, body: JSON.stringify(data) });
beforeEach(() => vi.resetAllMocks());
it("rejects missing and incorrect credentials before queue or storage access", async () => {
  for (const headers of [{}, { authorization: "Bearer wrong" }] as Record<string, string>[]) {
    expect((await POST(post({ op: "claim" }, headers as typeof auth))).status).toBe(401);
    expect((await GET(new Request("https://example.test", { headers }))).status).toBe(401);
  }
  expect(mocks.claim).not.toHaveBeenCalled(); expect(mocks.get).not.toHaveBeenCalled(); expect(mocks.heartbeat).not.toHaveBeenCalled();
});
it("records a heartbeat with sanitized worker status on every claim", async () => {
  mocks.claim.mockResolvedValue(null);
  const status = { workerVersion: "2", engine: "ClamAV 1.4.3/27777", definitionsAt: "2026-09-29T04:00:00.000Z", consecutiveErrors: 0 };
  expect((await POST(post({ op: "claim", status }))).status).toBe(200);
  expect(mocks.heartbeat).toHaveBeenCalledWith("scan-worker", "ok", status);
  await POST(post({ op: "claim" }));
  expect(mocks.heartbeat).toHaveBeenLastCalledWith("scan-worker", "ok", {});
});
it("records an engine-unavailable heartbeat without claiming a file or spending a scan attempt", async () => {
  expect(await (await POST(post({ op: "heartbeat", status: { lastError: "clamd_unavailable", consecutiveErrors: 1 } }))).json()).toEqual({ accepted: true });
  expect(mocks.heartbeat).toHaveBeenCalledWith("scan-worker", "engine_unavailable", { lastError: "clamd_unavailable", consecutiveErrors: 1 });
  expect(mocks.claim).not.toHaveBeenCalled();
});
it("rejects worker status carrying free text such as file names or paths", async () => {
  for (const status of [{ lastError: "C:\\Users\\secret.pdf" }, { engine: "x".repeat(200) }, { unexpected: "field" }]) {
    expect((await POST(post({ op: "claim", status }))).status).toBe(400);
  }
  expect(mocks.heartbeat).not.toHaveBeenCalled(); expect(mocks.claim).not.toHaveBeenCalled();
});
it("returns no job when the queue is empty", async () => {
  mocks.claim.mockResolvedValue(null);
  expect(await (await POST(post({ op: "claim" }))).json()).toEqual({ job: null });
});
it("rejects malformed and oversized results", async () => {
  expect((await POST(post({ op: "result", assetId, attemptId, verdict: "clean" }))).status).toBe(400);
  expect((await POST(post({ op: "claim", padding: "x".repeat(5000) }))).status).toBe(400);
  expect(mocks.finish).not.toHaveBeenCalled();
});
it("rejects stale or replayed results without launching analysis", async () => {
  mocks.finish.mockResolvedValue(undefined);
  expect((await POST(post({ op: "result", assetId, attemptId, verdict: "clean", sha256: "b".repeat(64) }))).status).toBe(409);
  expect(mocks.after).not.toHaveBeenCalled();
});
it.each(["infected", "error"])("never starts analysis for %s", async verdict => {
  mocks.finish.mockResolvedValue({ id: assetId });
  expect((await POST(post({ op: "result", assetId, attemptId, verdict, sha256: "b".repeat(64) }))).status).toBe(200);
  expect(mocks.after).not.toHaveBeenCalled();
});
it("starts background analysis only after the clean result is accepted", async () => {
  mocks.finish.mockResolvedValue({ id: assetId });
  expect((await POST(post({ op: "result", assetId, attemptId, verdict: "clean", sha256: "b".repeat(64) }))).status).toBe(200);
  expect(mocks.after).toHaveBeenCalledOnce();
});
it("never downloads an unowned or expired job", async () => {
  mocks.owned.mockResolvedValue(undefined);
  const request = new Request("https://example.test", { headers: { ...auth, "x-scan-asset": assetId, "x-scan-attempt": attemptId } });
  expect((await GET(request)).status).toBe(409); expect(mocks.get).not.toHaveBeenCalled();
});
it("streams only the owned object's bytes without exposing storage credentials", async () => {
  mocks.owned.mockResolvedValue({ objectKey: "private/claimed.pdf" });
  mocks.get.mockResolvedValue({ statusCode: 200, stream: new Response("file").body });
  const response = await GET(new Request("https://example.test", { headers: { ...auth, "x-scan-asset": assetId, "x-scan-attempt": attemptId } }));
  expect(await response.text()).toBe("file"); expect(response.headers.get("cache-control")).toContain("no-store");
  expect(mocks.get).toHaveBeenCalledWith("private/claimed.pdf", { access: "private", useCache: false });
});
it("uses an idle worker poll to resume one stranded analysis, and never while a scan job is handed out", async () => {
  mocks.claim.mockResolvedValue(null);
  mocks.stranded.mockResolvedValue({ id: assetId });
  await POST(post({ op: "claim" }));
  expect(mocks.after).toHaveBeenCalledTimes(1);
  await mocks.after.mock.calls[0][0]();
  expect(mocks.execute).toHaveBeenCalledWith({ id: assetId });
  mocks.after.mockClear();
  mocks.claim.mockResolvedValue({ assetId, attemptId, byteSize: 10, leaseMs: 300000 });
  await POST(post({ op: "claim" }));
  expect(mocks.after).not.toHaveBeenCalled();
});
