import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ set: vi.fn(), actor: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: mocks.set }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: async () => ({ data: { user: { id: "member" } } }) } }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
import { switchOrganizationAction } from "./organization-actions";
it("sets an API-visible preference only after membership verification and expires the old cookie", async () => {
  mocks.set.mockClear(); mocks.actor.mockResolvedValue({ role: "member" });
  const form = new FormData(); form.set("organizationId", "second");
  await expect(switchOrganizationAction(form)).rejects.toThrow("redirect");
  expect(mocks.actor).toHaveBeenCalledWith("member", "second");
  expect(mocks.set).toHaveBeenCalledWith("StimaPulse-org", "", { path: "/workspace", maxAge: 0 });
  expect(mocks.set).toHaveBeenCalledWith("StimaPulse-org-v2", "second", expect.objectContaining({ path: "/", httpOnly: true }));
});
it("does not change preference for a foreign organization", async () => {
  mocks.set.mockClear(); mocks.actor.mockResolvedValue(null);
  const form = new FormData(); form.set("organizationId", "foreign"); await switchOrganizationAction(form);
  expect(mocks.set).not.toHaveBeenCalled();
});
