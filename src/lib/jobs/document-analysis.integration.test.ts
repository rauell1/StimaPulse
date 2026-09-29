import { describe, expect, it, vi } from "vitest";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import { organizations, uploadedAssets } from "@/db/schema";
vi.mock("@/db", async () => {
  const { neon } = await import("@neondatabase/serverless");
  const { drizzle } = await import("drizzle-orm/neon-http");
  return { db: () => drizzle(neon(process.env.TEST_DATABASE_URL!)) };
});
vi.mock("@/lib/ai/analyze-document", () => ({ analyzeDocument: async () => ({ projectSummary: "Synthetic provider result" }) }));
import { claimDocumentAnalysis, executeDocumentAnalysis } from "./document-analysis";

describe.skipIf(!process.env.TEST_DATABASE_URL)("live analysis claims on a disposable database", () => {
  it("fences concurrent claims, stale publication, retry exhaustion and suspension", async () => {
    const database = drizzle(neon(process.env.TEST_DATABASE_URL!));
    const org = crypto.randomUUID(), id = crypto.randomUUID();
    try {
      await database.insert(organizations).values({ id: org, name: "Disposable analysis concurrency fixture" });
      await database.insert(uploadedAssets).values({ id, organizationId: org, objectKey: `qa/${id}.pdf`, fileName: "Synthetic claim fixture.pdf", contentType: "application/pdf", byteSize: 10, uploadedBy: "qa", scanStatus: "clean", scanVerifiedAt: new Date(), scanSha256: "a".repeat(64), aiDataUse: "non_confidential_evaluation" });
      const claims = await Promise.all(Array.from({ length: 8 }, () => claimDocumentAnalysis(id)));
      expect(claims.filter(Boolean)).toHaveLength(1);
      const first = claims.find(Boolean)!;
      expect(first.analysisAttempts).toBe(1);
      await database.update(uploadedAssets).set({ analysisStartedAt: new Date(0) }).where(eq(uploadedAssets.id, id));
      const second = (await claimDocumentAnalysis(id))!;
      expect(second.analysisAttempts).toBe(2);
      await executeDocumentAnalysis(first);
      const [stale] = await database.select().from(uploadedAssets).where(eq(uploadedAssets.id, id));
      expect(stale.analysisStatus).toBe("processing");
      expect(stale.analysisResult).toBeNull();
      expect(stale.analysisAttemptId).toBe(second.analysisAttemptId);
      await database.update(uploadedAssets).set({ analysisStatus: "failed" }).where(eq(uploadedAssets.id, id));
      await database.update(organizations).set({ deletedAt: new Date() }).where(eq(organizations.id, org));
      expect(await claimDocumentAnalysis(id)).toBeUndefined();
      await executeDocumentAnalysis(second);
      const [suspended] = await database.select().from(uploadedAssets).where(eq(uploadedAssets.id, id));
      expect(suspended.analysisResult).toBeNull();
      await database.update(organizations).set({ deletedAt: null }).where(eq(organizations.id, org));
      const third = (await claimDocumentAnalysis(id))!;
      expect(third.analysisAttempts).toBe(3);
      await database.update(uploadedAssets).set({ analysisStatus: "failed" }).where(eq(uploadedAssets.id, id));
      expect(await claimDocumentAnalysis(id)).toBeUndefined();
    } finally {
      await database.delete(organizations).where(eq(organizations.id, org));
    }
  }, 60000);
});
