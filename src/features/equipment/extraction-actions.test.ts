import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), context: vi.fn(), actor: vi.fn(), can: vi.fn(), rows: vi.fn(), limit: vi.fn(), extract: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.auth } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/lib/authz/policy", () => ({ can: mocks.can }));
vi.mock("@/db", () => ({ db: () => ({ select: () => ({ from: () => ({ where: () => ({ limit: mocks.rows }) }) }) }) }));
vi.mock("@/lib/security/rate-limit", () => ({ createInMemoryRateLimiter: () => ({ check: mocks.limit }) }));
vi.mock("@/lib/ai/equipment-extraction", () => ({ extractEquipment: mocks.extract }));
import { extractEquipmentAction } from "./extraction-actions";
const request = { assetId: crypto.randomUUID(), kind: "inverter", brand: "DromPower", model: "DP-5", nonConfidential: true };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ data: { user: { id: "user", emailVerified: true } } });
  mocks.context.mockResolvedValue({ organization: { id: "org" } }); mocks.actor.mockResolvedValue({ organizationId: "org" }); mocks.can.mockReturnValue(true);
  mocks.rows.mockResolvedValue([{ objectKey: "private.pdf", contentType: "application/pdf", scanStatus: "clean", scanVerifiedAt: new Date(), scanSha256: "hash" }]);
  mocks.limit.mockResolvedValue({ allowed: true }); mocks.extract.mockResolvedValue({ suggestions: [], warnings: [] });
});
it("uses authorized organization and scanned hash, and rechecks access", async () => {
  expect((await extractEquipmentAction(request)).result).toBeDefined();
  expect(mocks.extract).toHaveBeenCalledWith(expect.objectContaining({ organizationId: "org", sha256: "hash", brand: "DromPower", model: "DP-5" }));
  expect(mocks.actor).toHaveBeenCalledTimes(2);
});
it("blocks absent consent, unverified users and unauthorized roles", async () => {
  await extractEquipmentAction({ ...request, nonConfidential: false }); expect(mocks.auth).not.toHaveBeenCalled();
  mocks.auth.mockResolvedValue({ data: { user: { emailVerified: false } } }); await extractEquipmentAction(request); expect(mocks.rows).not.toHaveBeenCalled();
  mocks.auth.mockResolvedValue({ data: { user: { emailVerified: true } } }); mocks.can.mockReturnValue(false); await extractEquipmentAction(request); expect(mocks.extract).not.toHaveBeenCalled();
});
it.each([undefined, { contentType: "application/pdf", scanStatus: "pending" }, { contentType: "application/pdf", scanStatus: "clean" }, { contentType: "image/png", scanStatus: "clean", scanVerifiedAt: new Date(), scanSha256: "hash" }])("blocks inaccessible and unverified documents", async asset => {
  mocks.rows.mockResolvedValue(asset ? [asset] : []); expect((await extractEquipmentAction(request)).error).toBeDefined(); expect(mocks.extract).not.toHaveBeenCalled();
});
it("fails closed on rate-limit outage and revoked access", async () => {
  mocks.limit.mockResolvedValue({ allowed: false, available: false }); await extractEquipmentAction(request); expect(mocks.extract).not.toHaveBeenCalled();
  mocks.limit.mockResolvedValue({ allowed: true }); mocks.can.mockReturnValueOnce(true).mockReturnValueOnce(false); expect((await extractEquipmentAction(request)).result).toBeUndefined();
});
it("does not expose provider errors or secrets", async () => {
  mocks.extract.mockRejectedValue(new Error("secret provider response")); expect((await extractEquipmentAction(request)).error).not.toContain("secret");
});
