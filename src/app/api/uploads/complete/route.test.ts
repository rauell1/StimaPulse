import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ context: vi.fn(), head: vi.fn(), db: vi.fn() }));
// These tests cover the scanner flow; the scanning-disabled release is tested in
// src/lib/uploads/release-unscanned.test.ts.
vi.mock("@/lib/uploads/http-scanner", () => ({ httpScannerEnabled: () => false, scanUploadedAsset: async () => undefined }));
vi.mock("@/lib/uploads/release-unscanned", () => ({ scanningEnabled: () => true, releaseWithoutScan: async () => undefined }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: m.context }));
vi.mock("@vercel/blob", () => ({ head: m.head }));
vi.mock("@/db", () => ({ db: m.db }));
import { POST } from "./route";
beforeEach(() => { vi.resetAllMocks(); m.context.mockResolvedValue({ authUserId: "user-a", organization: { id: "org-a", role: "owner" } }); });
it.each(["uploads/org-b/user-a/file", "uploads/org-a/user-b/file", "old-private.pdf"])("rejects foreign upload completion before storage access: %s", async pathname => {
  const response = await POST(new Request("https://test/api/uploads/complete", { method: "POST", body: JSON.stringify({ pathname, url: "https://example.public.blob.vercel-storage.com/file", fileName: "brief.pdf", contentType: "application/pdf", byteSize: 100 }) }));
  expect(response.status).toBe(404);
  expect(m.head).not.toHaveBeenCalled();
  expect(m.db).not.toHaveBeenCalled();
});
function completion(extra: Record<string, unknown> = {}) {
  return new Request("https://test/api/uploads/complete", { method: "POST", body: JSON.stringify({ pathname: "uploads/org-a/user-a/brief.pdf",
    url: "https://example.public.blob.vercel-storage.com/brief.pdf", fileName: "brief.pdf", contentType: "application/pdf", byteSize: 100, ...extra }) });
}
function stubStorage() {
  const values = vi.fn(() => ({ returning: async () => [{ id: "asset-1" }] }));
  m.head.mockResolvedValue({ pathname: "uploads/org-a/user-a/brief.pdf", size: 100, contentType: "application/pdf" });
  m.db.mockReturnValue({ select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }), insert: () => ({ values }) });
  return values;
}
it.each([[{}, null], [{ aiDataUse: "non_confidential_evaluation" }, "non_confidential_evaluation"]])("records the uploader's AI data-use attestation (%j)", async (extra, expected) => {
  const values = stubStorage();
  expect((await POST(completion(extra))).status).toBe(200);
  expect(values).toHaveBeenCalledWith(expect.objectContaining({ aiDataUse: expected, scanStatus: "pending" }));
});
it("rejects any other data-use claim instead of storing it", async () => {
  const values = stubStorage();
  expect((await POST(completion({ aiDataUse: "customer_confidential_ok" }))).status).toBe(400);
  expect(values).not.toHaveBeenCalled();
});
