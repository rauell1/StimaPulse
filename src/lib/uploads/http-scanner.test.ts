import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  returning: vi.fn(),
  get: vi.fn(),
  finishScan: vi.fn(),
  recordHeartbeat: vi.fn(),
  claimDocumentAnalysis: vi.fn(),
  executeDocumentAnalysis: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: () => ({
    update: () => ({
      set: () => ({
        where: () => ({
          returning: mocks.returning,
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/storage/blob-compat", () => ({ get: mocks.get }));
vi.mock("@/lib/jobs/malware-scan", () => ({ finishScan: mocks.finishScan }));
vi.mock("@/lib/operations/heartbeat-store", () => ({ recordHeartbeat: mocks.recordHeartbeat }));
vi.mock("@/lib/jobs/document-analysis", () => ({
  claimDocumentAnalysis: mocks.claimDocumentAnalysis,
  executeDocumentAnalysis: mocks.executeDocumentAnalysis,
}));

import { httpScannerEnabled, scanUploadedAsset } from "./http-scanner";

const VALID_TOKEN = "a".repeat(64);
const VALID_SHA = "b".repeat(64);

describe("HTTP push malware scanner", () => {
  const prevUrl = process.env.MALWARE_SCAN_HTTP_URL;
  const prevToken = process.env.MALWARE_SCAN_HTTP_TOKEN;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.MALWARE_SCAN_HTTP_URL;
    delete process.env.MALWARE_SCAN_HTTP_TOKEN;
  });

  afterEach(() => {
    if (prevUrl === undefined) delete process.env.MALWARE_SCAN_HTTP_URL;
    else process.env.MALWARE_SCAN_HTTP_URL = prevUrl;
    if (prevToken === undefined) delete process.env.MALWARE_SCAN_HTTP_TOKEN;
    else process.env.MALWARE_SCAN_HTTP_TOKEN = prevToken;
  });

  it("enables only when both URL and 64+ char token are set", () => {
    expect(httpScannerEnabled()).toBe(false);
    process.env.MALWARE_SCAN_HTTP_URL = "https://scanner.stimapulse.com";
    expect(httpScannerEnabled()).toBe(false);
    process.env.MALWARE_SCAN_HTTP_TOKEN = "short";
    expect(httpScannerEnabled()).toBe(false);
    process.env.MALWARE_SCAN_HTTP_TOKEN = VALID_TOKEN;
    expect(httpScannerEnabled()).toBe(true);
  });

  it("pushes file bytes on upload, marks clean, records heartbeat, and triggers analysis", async () => {
    process.env.MALWARE_SCAN_HTTP_URL = "https://scanner.stimapulse.com/";
    process.env.MALWARE_SCAN_HTTP_TOKEN = VALID_TOKEN;
    mocks.returning.mockResolvedValue([{ id: "asset-1", objectKey: "org/file.pdf" }]);
    mocks.get.mockResolvedValue({
      statusCode: 200,
      stream: new Response("pdf-bytes").body,
    });
    mocks.claimDocumentAnalysis.mockResolvedValue({ id: "asset-1" });

    const fetcher: typeof fetch = vi.fn(async (url, init) => {
      expect(url).toBe("https://scanner.stimapulse.com/scan");
      expect(init?.method).toBe("POST");
      expect(init?.redirect).toBe("manual");
      return Response.json({ verdict: "clean", sha256: VALID_SHA, engine: "ClamAV 1.4" });
    });

    await scanUploadedAsset("asset-1", fetcher);

    expect(mocks.finishScan).toHaveBeenCalledWith("asset-1", expect.any(String), "clean", VALID_SHA);
    expect(mocks.recordHeartbeat).toHaveBeenCalledWith("scan-worker", "ok", expect.objectContaining({ mode: "http-push" }));
    expect(mocks.executeDocumentAnalysis).toHaveBeenCalledWith({ id: "asset-1" });
  });

  it("quarantines infected uploads without starting document analysis", async () => {
    process.env.MALWARE_SCAN_HTTP_URL = "https://scanner.stimapulse.com";
    process.env.MALWARE_SCAN_HTTP_TOKEN = VALID_TOKEN;
    mocks.returning.mockResolvedValue([{ id: "asset-2", objectKey: "org/bad.pdf" }]);
    mocks.get.mockResolvedValue({
      statusCode: 200,
      stream: new Response("eicar").body,
    });

    const fetcher: typeof fetch = vi.fn(async () =>
      Response.json({ verdict: "infected", sha256: VALID_SHA, signature: "Eicar-Signature" }),
    );

    await scanUploadedAsset("asset-2", fetcher);

    expect(mocks.finishScan).toHaveBeenCalledWith("asset-2", expect.any(String), "infected", VALID_SHA);
    expect(mocks.claimDocumentAnalysis).not.toHaveBeenCalled();
  });

  it("fails closed with error verdict when scanner HTTP endpoint fails", async () => {
    process.env.MALWARE_SCAN_HTTP_URL = "https://scanner.stimapulse.com";
    process.env.MALWARE_SCAN_HTTP_TOKEN = VALID_TOKEN;
    mocks.returning.mockResolvedValue([{ id: "asset-3", objectKey: "org/file.pdf" }]);
    mocks.get.mockResolvedValue({
      statusCode: 200,
      stream: new Response("pdf-bytes").body,
    });

    const fetcher: typeof fetch = vi.fn(async () => new Response("Unavailable", { status: 503 }));

    await scanUploadedAsset("asset-3", fetcher);

    expect(mocks.finishScan).toHaveBeenCalledWith("asset-3", expect.any(String), "error");
    expect(mocks.claimDocumentAnalysis).not.toHaveBeenCalled();
  });
});
