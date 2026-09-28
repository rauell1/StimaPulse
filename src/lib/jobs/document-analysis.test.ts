import { beforeEach, expect, it, vi } from "vitest";
import type { uploadedAssets } from "@/db/schema/operations";
const mocks = vi.hoisted(() => ({ analyze: vi.fn(), set: vi.fn(), where: vi.fn() }));
vi.mock("@/lib/ai/analyze-document", () => ({ analyzeDocument: mocks.analyze }));
vi.mock("@/lib/observability/logger", () => ({ logger: { info: vi.fn(), error: vi.fn() } }));
vi.mock("@/db", () => ({ db: () => ({ update: () => ({ set: mocks.set }) }) }));
import { analysisState, executeDocumentAnalysis } from "./document-analysis";
const asset = { scanStatus: "clean", scanSha256: "a".repeat(64), scanVerifiedAt: new Date(), id: "asset", objectKey: "private.pdf", analysisAttemptId: "attempt", analysisStatus: "processing", analysisStartedAt: new Date(), analysisResult: null, analysisError: null } as typeof uploadedAssets.$inferSelect;
beforeEach(() => { vi.resetAllMocks(); mocks.set.mockReturnValue({ where: mocks.where }); mocks.where.mockResolvedValue(undefined); });
it("saves successful results for later auto-fill", async () => {
  mocks.analyze.mockResolvedValue({ projectSummary: "Saved brief" });
  await executeDocumentAnalysis(asset);
  expect(mocks.set).toHaveBeenCalledWith({ analysisStatus: "completed", analysisResult: { projectSummary: "Saved brief" }, analysisError: null });
});
it("persists a retryable failure when the provider times out", async () => {
  mocks.analyze.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
  await executeDocumentAnalysis(asset);
  expect(mocks.set).toHaveBeenCalledWith(expect.objectContaining({ analysisStatus: "failed", analysisError: expect.stringContaining("timed out") }));
});
it("marks abandoned attempts retryable instead of showing a permanent spinner", () => {
  expect(analysisState({ ...asset, analysisStartedAt: new Date(Date.now() - 300_000) }).status).toBe("failed");
  expect(analysisState(asset).status).toBe("processing");
});

it("never analyzes an unverified historical clean flag", async () => {
  await executeDocumentAnalysis({ ...asset, scanVerifiedAt: null });
  expect(mocks.analyze).not.toHaveBeenCalled();
  expect(analysisState({ ...asset, scanVerifiedAt: null, analysisStatus: "completed", analysisResult: { private: true } })).toMatchObject({ status: "scanning", result: null });
});

it("stops retrying exhausted interrupted and failed jobs, preserving successful results", () => {
  expect(analysisState({ ...asset, analysisAttempts: 3, analysisStatus: "failed" })).toMatchObject({ status: "failed", retryable: false });
  expect(analysisState({ ...asset, analysisAttempts: 3, analysisStartedAt: new Date(0) })).toMatchObject({ retryable: false });
  expect(analysisState({ ...asset, analysisAttempts: 3, analysisStatus: "completed", analysisResult: { saved: true } })).toMatchObject({ status: "completed", result: { saved: true } });
});
