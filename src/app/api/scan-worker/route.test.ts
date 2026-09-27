import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ claim: vi.fn(), owned: vi.fn(), finish: vi.fn(), get: vi.fn(), after: vi.fn(), analysis: vi.fn() }));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => ({ MALWARE_SCAN_WORKER_TOKEN: "a".repeat(64) }) }));
vi.mock("@/lib/jobs/malware-scan", async original => ({ ...await original<typeof import("@/lib/jobs/malware-scan")>(), claimScan: mocks.claim, ownedScan: mocks.owned, finishScan: mocks.finish }));
vi.mock("@vercel/blob", () => ({ get: mocks.get }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/jobs/document-analysis", () => ({ claimDocumentAnalysis: mocks.analysis, executeDocumentAnalysis: vi.fn() }));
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
  expect(mocks.claim).not.toHaveBeenCalled(); expect(mocks.get).not.toHaveBeenCalled();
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
