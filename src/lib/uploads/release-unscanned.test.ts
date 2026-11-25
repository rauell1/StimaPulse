import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pending: [] as Array<Record<string, unknown>>,
  updated: [] as Array<{ id: string }>,
  set: vi.fn(),
  get: vi.fn(),
  claim: vi.fn(),
  execute: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/storage/blob-compat", () => ({ get: mocks.get }));
vi.mock("@/lib/jobs/document-analysis", () => ({ claimDocumentAnalysis: mocks.claim, executeDocumentAnalysis: mocks.execute }));
vi.mock("@/lib/observability/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn() } }));
vi.mock("@/db", () => ({
  db: () => ({
    select: () => ({ from: () => ({ where: () => ({ limit: async () => mocks.pending }) }) }),
    update: () => ({ set: (values: unknown) => { mocks.set(values); return { where: () => ({ returning: async () => mocks.updated }) }; } }),
  }),
}));

import { isVerifiedClean, UNSCANNED_STATUS } from "./scan-policy";
import { releaseWithoutScan, scanningEnabled } from "./release-unscanned";

const bytes = new TextEncoder().encode("%PDF-1.7 synthetic upload");
const stream = () => new Response(bytes).body;

beforeEach(() => {
  delete process.env.MALWARE_SCAN_WORKER_TOKEN;
  mocks.pending = [{ id: "asset-1", objectKey: "org/user/file", scanStatus: "pending" }];
  mocks.updated = [{ id: "asset-1" }];
  for (const fn of [mocks.set, mocks.get, mocks.claim, mocks.execute]) fn.mockReset();
  mocks.get.mockImplementation(async () => ({ statusCode: 200, stream: stream() }));
  mocks.claim.mockResolvedValue({ id: "asset-1" });
});

describe("releasing uploads while malware scanning is disabled", () => {
  it("treats scanning as disabled without a worker token", () => {
    expect(scanningEnabled()).toBe(false);
    process.env.MALWARE_SCAN_WORKER_TOKEN = "t".repeat(64);
    expect(scanningEnabled()).toBe(true);
  });

  it("marks a pending upload unscanned with its SHA-256 and starts analysis", async () => {
    await releaseWithoutScan("asset-1");
    const values = mocks.set.mock.calls[0][0];
    expect(values.scanStatus).toBe(UNSCANNED_STATUS);
    expect(values.scanSha256).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(values.scanVerifiedAt).toBeInstanceOf(Date);
    expect(mocks.claim).toHaveBeenCalledWith("asset-1");
    expect(mocks.execute).toHaveBeenCalledWith({ id: "asset-1" });
  });

  it("does nothing while scanning is enabled", async () => {
    process.env.MALWARE_SCAN_WORKER_TOKEN = "t".repeat(64);
    await releaseWithoutScan("asset-1");
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("leaves uploads that are no longer pending alone", async () => {
    mocks.pending = [];
    await releaseWithoutScan("asset-1");
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("does not release a file it cannot read", async () => {
    mocks.get.mockResolvedValue(null);
    await releaseWithoutScan("asset-1");
    expect(mocks.set).not.toHaveBeenCalled();
    expect(mocks.claim).not.toHaveBeenCalled();
  });

  it("does not start analysis when another request released it first", async () => {
    mocks.updated = [];
    await releaseWithoutScan("asset-1");
    expect(mocks.claim).not.toHaveBeenCalled();
  });

  it("lets unscanned uploads be used but keeps infected and pending ones blocked", () => {
    expect(isVerifiedClean({ scanStatus: UNSCANNED_STATUS, scanVerifiedAt: new Date() })).toBe(true);
    expect(isVerifiedClean({ scanStatus: "clean", scanVerifiedAt: new Date() })).toBe(true);
    expect(isVerifiedClean({ scanStatus: "infected", scanVerifiedAt: new Date() })).toBe(false);
    expect(isVerifiedClean({ scanStatus: "pending", scanVerifiedAt: null })).toBe(false);
  });
});
