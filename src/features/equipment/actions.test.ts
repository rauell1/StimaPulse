import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), context: vi.fn(), actor: vi.fn(), catalog: vi.fn(), values: vi.fn(), batch: vi.fn(), revalidate: vi.fn(), assets: [] as Array<Record<string, unknown>> }));
vi.mock("@/lib/auth", () => ({ auth: { getSession: mocks.auth } }));
vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/features/workspace/sizing-catalog-source", () => ({ loadSizingCatalog: mocks.catalog }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/lib/observability/logger", () => ({ logger: { warn: vi.fn() } }));
vi.mock("@/db", () => ({ db: () => ({ select: () => { const query = { from: () => query, where: () => query, limit: async () => mocks.assets }; return query; }, insert: () => ({ values: (input: unknown) => { mocks.values(input); return { onConflictDoNothing: () => ({ returning: () => "mutation" }) }; } }), execute: (query: unknown) => query, batch: mocks.batch }) }));
import { saveEquipmentProfile } from "./actions";
const ORG = "00000000-0000-4000-8000-000000000010";
function request() { return { region: "KE", submission: { kind: "panel", expectedCatalogVersion: DEFAULT_SIZING_CATALOG.version, revisionOf: null,
  effectiveFrom: "2026-10-01", datasheetUrl: "https://example.com/panel.pdf",
  product: { brand: "Customer brand", model: "500W", watts: 500, vmpV: 40, vocV: 48, impA: 12.5, iscA: 14, gammaFracPerC: -0.003, vocTemperatureCoeffFracPerC: -0.0028, price: 10000 } } }; }
beforeEach(() => {
  vi.clearAllMocks(); mocks.assets = []; mocks.auth.mockResolvedValue({ data: { user: { id: "verified-user", emailVerified: true } } });
  mocks.context.mockResolvedValue({ organization: { id: ORG }, degraded: false });
  mocks.actor.mockResolvedValue({ authUserId: "verified-user", organizationId: ORG, role: "owner", planTier: "free", planExpiresAt: null });
  mocks.catalog.mockResolvedValue(DEFAULT_SIZING_CATALOG); mocks.batch.mockResolvedValue([[{ id: "catalog-id" }], { rows: [] }]);
});
it("denies unverified users before reading workspace equipment", async () => {
  mocks.auth.mockResolvedValue({ data: { user: { id: "user", emailVerified: false } } });
  expect((await saveEquipmentProfile(request())).error).toContain("verified email"); expect(mocks.catalog).not.toHaveBeenCalled();
});
it.each(["viewer", "member"])("denies writes by %s even with forged organization and actor fields", async role => {
  mocks.actor.mockResolvedValue({ authUserId: "verified-user", organizationId: ORG, role, planTier: "pro" });
  expect((await saveEquipmentProfile({ ...request(), organizationId: "other", role: "owner" })).error).toContain("owners"); expect(mocks.values).not.toHaveBeenCalled();
});
it("denies cross-workspace membership and degraded context", async () => {
  mocks.actor.mockResolvedValue({ authUserId: "verified-user", organizationId: "other", role: "owner", planTier: "pro" });
  expect((await saveEquipmentProfile(request())).error).toContain("owners");
  mocks.context.mockResolvedValue({ organization: { id: ORG }, degraded: true });
  expect((await saveEquipmentProfile(request())).error).toContain("working workspace");
});
it("saves only a private revision in the session workspace, with audit in the same transaction", async () => {
  const result = await saveEquipmentProfile({ ...request(), organizationId: "other" });
  expect(result.savedId).toMatch(/^private-/);
  const record = mocks.values.mock.calls[0]![0];
  expect(record.organizationId).toBe(ORG); expect(record.slug).toBe("workspace-equipment-ke");
  expect(record.panels.at(-1)).toMatchObject({ confidence: "estimated", profile: { revision: 1, specificationStatus: "user-supplied" } });
  expect(mocks.batch.mock.calls[0]![0]).toHaveLength(2);
  expect(mocks.actor).toHaveBeenCalledWith("verified-user", ORG);
});
it("rejects an obsolete edit without writing any row", async () => {
  const input = request(); input.submission.expectedCatalogVersion = "stale";
  expect((await saveEquipmentProfile(input)).error).toContain("Reload"); expect(mocks.values).not.toHaveBeenCalled();
});
it("reports concurrent saves as conflicts instead of overwriting the other profile", async () => {
  mocks.batch.mockResolvedValue([[], { rows: [] }]);
  expect((await saveEquipmentProfile(request())).error).toContain("Reload"); expect(mocks.revalidate).not.toHaveBeenCalled();
});
it("uses a market-specific storage key to avoid collisions across regions", async () => {
  mocks.catalog.mockResolvedValue({ ...DEFAULT_SIZING_CATALOG, costBook: { ...DEFAULT_SIZING_CATALOG.costBook, region: "UG", currency: "UGX" } });
  const result = await saveEquipmentProfile({ ...request(), region: "UG" });
  expect(result.savedId).toBeDefined(); expect(mocks.values.mock.calls[0]![0].slug).toBe("workspace-equipment-ug");
});
it("reports storage failure without claiming a successful equipment save", async () => {
  mocks.batch.mockRejectedValue(new Error("database detail"));
  const result = await saveEquipmentProfile(request()); expect(result.savedId).toBeUndefined(); expect(result.error).not.toContain("database detail");
});

it("rejects missing, foreign, pending or unverified clean attachments before recording specifications", async () => {
  const input = request() as ReturnType<typeof request> & { submission: { datasheetAssetId?: string } };
  input.submission.datasheetAssetId = "00000000-0000-4000-8000-000000000099";
  for (const assets of [[], [{ scanStatus: "pending", scanVerifiedAt: null }], [{ scanStatus: "clean", scanVerifiedAt: null }]]) {
    mocks.assets = assets;
    expect((await saveEquipmentProfile(input)).error).toContain("verified clean");
  }
  expect(mocks.values).not.toHaveBeenCalled();
  mocks.assets = [{ scanStatus: "clean", scanVerifiedAt: new Date() }];
  expect((await saveEquipmentProfile(input)).savedId).toBeDefined();
});
