import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), database: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.session } }));
vi.mock("@/db", () => ({ db: mocks.database }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("./queries", () => ({ getWorkspaceContext: vi.fn() }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: vi.fn() }));
import { joinOrganizationAction } from "./actions";
it("rejects a foreign organization ID even for a verified signed-in user", async () => {
  mocks.session.mockResolvedValue({ data: { user: { id: "attacker", email: "user@shared.example", emailVerified: true } } });
  const form = new FormData(); form.set("organizationId", crypto.randomUUID());
  expect(await joinOrganizationAction({}, form)).toEqual({ error: expect.stringContaining("not available") });
  expect(mocks.database).not.toHaveBeenCalled();
});
