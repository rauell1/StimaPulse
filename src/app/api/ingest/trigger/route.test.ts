import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: vi.fn(),
  actor: vi.fn(),
  can: vi.fn(),
  rateLimit: vi.fn(),
  index: vi.fn(),
  extractSupplier: vi.fn(),
  extractTariff: vi.fn(),
}));

vi.mock("@/features/workspace/queries", () => ({ getWorkspaceContext: mocks.context }));
vi.mock("@/lib/authz/membership", () => ({ resolveActor: mocks.actor }));
vi.mock("@/lib/authz/policy", () => ({ can: mocks.can }));
vi.mock("@/lib/security/rate-limit", () => ({
  apiRateLimiter: { check: mocks.rateLimit },
  getClientIp: () => "127.0.0.1",
  rateLimitKey: (scope: string, subject: string) => `${scope}:${subject}`,
  rateLimitUnavailableResponse: () => Response.json({ error: "unavailable" }, { status: 503 }),
  tooManyRequestsResponse: () => Response.json({ error: "rate limited" }, { status: 429 }),
}));
vi.mock("@/lib/ai/rag/indexer", () => ({ indexEngineeringMarkdown: mocks.index }));
vi.mock("@/lib/ai/structured-ingestion", () => ({
  extractSupplierPriceList: mocks.extractSupplier,
  extractKplcTariffCandidate: mocks.extractTariff,
}));

import { POST } from "./route";

const assetId = "11111111-1111-4111-8111-111111111111";
const sha = "a".repeat(64);

function makeRequest(body: unknown) {
  return new Request("https://stimapulse.com/api/ingest/trigger", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/ingest/trigger", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.context.mockResolvedValue({ authUserId: "user-1", organization: { id: "org-1" } });
    mocks.actor.mockResolvedValue({ authUserId: "user-1", organizationId: "org-1", role: "admin" });
    mocks.can.mockReturnValue(true);
    mocks.rateLimit.mockResolvedValue({ allowed: true, remaining: 59, resetAt: Date.now() + 60_000 });
    mocks.index.mockResolvedValue({ sourceId: "src-1", chunksIndexed: 3 });
    mocks.extractSupplier.mockResolvedValue({ sourceId: "src-2", candidate: { items: [] } });
    mocks.extractTariff.mockResolvedValue({ sourceId: "src-3", candidate: { tariffCode: "SC3" } });
  });

  it("enforces authentication and RBAC before reading the request", async () => {
    mocks.context.mockResolvedValueOnce(null);
    expect((await POST(makeRequest({}))).status).toBe(401);

    mocks.can.mockReturnValue(false);
    expect((await POST(makeRequest({}))).status).toBe(403);
    expect(mocks.index).not.toHaveBeenCalled();
  });

  it("dispatches engineering knowledge indexing to indexEngineeringMarkdown", async () => {
    const response = await POST(
      makeRequest({
        uploadedAssetId: assetId,
        category: "standard",
        sourceTitle: "IEC 60364-5-52",
        contentSha256: sha,
        pages: [{ page: 1, text: "# Scope\nCopper conductor sizing tables." }],
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "indexed", sourceId: "src-1", chunksIndexed: 3 });
    expect(mocks.index).toHaveBeenCalledWith({
      organizationId: "org-1",
      uploadedAssetId: assetId,
      sourceTitle: "IEC 60364-5-52",
      category: "standard",
      contentSha256: sha,
      pages: [{ page: 1, markdown: "# Scope\nCopper conductor sizing tables." }],
    });
  });

  it("dispatches supplier price lists and KPLC tariffs to review-only extraction", async () => {
    const supplier = await POST(
      makeRequest({
        uploadedAssetId: assetId,
        category: "supplier-pricelist",
        pages: [{ page: 1, text: "Deye 5kW Inverter KES 120000" }],
      }),
    );
    expect(supplier.status).toBe(200);
    expect((await supplier.json()).status).toBe("review-required");
    expect(mocks.extractSupplier).toHaveBeenCalledTimes(1);

    const tariff = await POST(
      makeRequest({
        uploadedAssetId: assetId,
        category: "kplc-tariff",
        pages: [{ page: 1, text: "KPLC SC3 Energy Charge KES 20.50" }],
      }),
    );
    expect(tariff.status).toBe(200);
    expect((await tariff.json()).status).toBe("review-required");
    expect(mocks.extractTariff).toHaveBeenCalledTimes(1);
  });
});
