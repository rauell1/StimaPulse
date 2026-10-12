import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), context: vi.fn(), actor: vi.fn(), load: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.auth } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/features/workspace/sizing-catalog-source", () => ({ loadSizingCatalog: mocks.load }));
import { GET } from "./route";
beforeEach(() => {
  vi.clearAllMocks(); mocks.auth.mockResolvedValue({ data: { user: { id: "session-user" } } });
  mocks.context.mockResolvedValue({ organization: { id: "session-org" }, degraded: false });
  mocks.actor.mockResolvedValue({ authUserId: "session-user", organizationId: "session-org", role: "viewer", planTier: "free" });
  mocks.load.mockResolvedValue(DEFAULT_SIZING_CATALOG);
});
it("returns the session workspace catalog with private no-store caching", async () => {
  const result = await GET(new Request("https://example.com/api/equipment/catalog?region=KE&organizationId=foreign"));
  expect(result.status).toBe(200); expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  expect(mocks.load).toHaveBeenCalledWith("session-org", "KE"); expect(mocks.actor).toHaveBeenCalledWith("session-user", "session-org");
});
it("denies anonymous requests and foreign memberships before loading private models", async () => {
  mocks.auth.mockResolvedValue({ data: null }); expect((await GET(new Request("https://example.com/api/equipment/catalog"))).status).toBe(401);
  mocks.auth.mockResolvedValue({ data: { user: { id: "session-user" } } }); mocks.actor.mockResolvedValue({ organizationId: "foreign", role: "owner" });
  expect((await GET(new Request("https://example.com/api/equipment/catalog"))).status).toBe(403); expect(mocks.load).not.toHaveBeenCalled();
});
it("rejects unsupported regions without a catalog read", async () => {
  expect((await GET(new Request("https://example.com/api/equipment/catalog?region=invalid"))).status).toBe(400); expect(mocks.load).not.toHaveBeenCalled();
});
it("does not substitute another catalog or expose database errors on failure", async () => {
  mocks.load.mockRejectedValue(new Error("private database detail"));
  const result = await GET(new Request("https://example.com/api/equipment/catalog"));
  expect(result.status).toBe(503); expect(await result.text()).not.toContain("private database detail");
});
