import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ context: vi.fn(), head: vi.fn(), db: vi.fn() }));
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
