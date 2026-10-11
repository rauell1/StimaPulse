import { beforeEach, expect, it, vi } from "vitest";
import sharp from "sharp";
const mocks = vi.hoisted(() => ({ role: "owner", set: vi.fn(), update: vi.fn(), where: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: async () => ({ data: { user: { id: "user-one" } } }) } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: async () => ({ organization: { id: "org-one" } }) }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: async () => ({ role: mocks.role }) }));
vi.mock("@/db", () => ({ db: () => ({ update: mocks.update }) }));
import { saveOrganizationBranding } from "./actions";
beforeEach(() => {
  vi.clearAllMocks(); mocks.role = "owner";
  mocks.update.mockReturnValue({ set: mocks.set });
  mocks.set.mockReturnValue({ where: mocks.where });
  mocks.where.mockReturnValue({ returning: async () => [{ id: "org-one" }] });
});
function form() {
  const data = new FormData();
  for (const [key, value] of Object.entries({ name: "Rauell Systems", logoUrl: "", brandColor: "#275D4A", contactEmail: "info@example.com", websiteUrl: "https://example.com", address: "Nairobi" })) data.set(key, value);
  return data;
}
it("saves uploaded logo pixels with the organization settings", async () => {
  const image = await sharp({ create: { width: 40, height: 20, channels: 3, background: "green" } }).jpeg().toBuffer();
  const data = form(); data.set("logoFile", new File([new Uint8Array(image)], "logo.jpg", { type: "image/jpeg" }));
  expect(await saveOrganizationBranding({}, data)).toEqual({ success: true });
  expect(mocks.set.mock.calls[0][0].logoUrl).toMatch(/^data:image\/png;base64,/);
  expect(mocks.set.mock.calls[0][0].name).toBe("Rauell Systems");
});
it("rejects non-admin changes before processing files or writing", async () => {
  mocks.role = "viewer";
  expect((await saveOrganizationBranding({}, form())).error).toBeTruthy();
  expect(mocks.update).not.toHaveBeenCalled();
});
it("supports removal and rejects unsafe links without a write", async () => {
  const data = form(); data.set("removeLogo", "on");
  expect(await saveOrganizationBranding({}, data)).toEqual({ success: true });
  expect(mocks.set.mock.calls[0][0].logoUrl).toBeNull();
  mocks.update.mockClear(); data.set("logoUrl", "javascript:alert(1)");
  expect((await saveOrganizationBranding({}, data)).error).toBeTruthy();
  expect(mocks.update).not.toHaveBeenCalled();
});
