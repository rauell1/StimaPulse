/**
 * Real-SQL checks against a disposable local PostgreSQL with all migrations applied.
 * Opt-in: LOCAL_POSTGRES_URL must point at a loopback database. Production uses Neon's
 * HTTP driver; this uses postgres.js with identical SQL, so it proves query semantics
 * (locking, filters, upserts), not the Neon transport.
 */
import { afterAll, describe, expect, it, vi } from "vitest";

const url = process.env.LOCAL_POSTGRES_URL;
const loopback = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));

vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const postgres = (await import("postgres")).default;
  const schema = await import("@/db/schema");
  const real = drizzle(postgres(process.env.LOCAL_POSTGRES_URL ?? "postgres://invalid@127.0.0.1:1/none", { max: 10 }), { schema });
  // Match the Neon HTTP driver's execute() shape ({ rows }).
  const wrapped = new Proxy(real, { get(target, property, receiver) {
    if (property === "execute") return async (query: Parameters<typeof real.execute>[0]) => ({ rows: Array.from(await target.execute(query)) });
    return Reflect.get(target, property, receiver);
  } });
  return { db: () => wrapped };
});
vi.mock("@/lib/ai/analyze-document", () => ({ analyzeDocument: async () => ({ projectSummary: "Synthetic provider result" }) }));

describe.skipIf(!loopback)("local PostgreSQL job semantics", async () => {
  const { db } = await import("@/db");
  const { organizations, uploadedAssets, operationalHeartbeats } = await import("@/db/schema");
  const { eq, inArray } = await import("drizzle-orm");
  const { claimStrandedAnalysis, executeDocumentAnalysis } = await import("./document-analysis");
  const { claimScan } = await import("./malware-scan");
  const { recordHeartbeat, loadHeartbeats } = await import("@/lib/operations/heartbeat-store");
  const orgs: string[] = [];
  const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);
  async function org(suspended = false) {
    const id = crypto.randomUUID(); orgs.push(id);
    await db().insert(organizations).values({ id, name: "Local job fixture", deletedAt: suspended ? new Date() : null });
    return id;
  }
  async function asset(organizationId: string, values: Partial<typeof uploadedAssets.$inferInsert>) {
    const id = crypto.randomUUID();
    await db().insert(uploadedAssets).values({ id, organizationId, objectKey: `qa/${id}.pdf`, fileName: "Synthetic.pdf", contentType: "application/pdf",
      byteSize: 10, uploadedBy: "qa", scanStatus: "clean", scanVerifiedAt: minutesAgo(5), scanSha256: "a".repeat(64), aiDataUse: "non_confidential_evaluation", ...values });
    return id;
  }
  afterAll(async () => {
    if (orgs.length) {
      await db().delete(uploadedAssets).where(inArray(uploadedAssets.organizationId, orgs));
      await db().delete(organizations).where(inArray(organizations.id, orgs));
    }
    await db().delete(operationalHeartbeats);
  });

  it("resumes only eligible stranded analyses, once each, within the attempt budget", async () => {
    await db().update(uploadedAssets).set({ deletedAt: new Date() }); // isolate from earlier runs
    const active = await org(); const suspended = await org(true);
    const neverStarted = await asset(active, { analysisStatus: "idle" });
    const interrupted = await asset(active, { analysisStatus: "processing", analysisStartedAt: minutesAgo(10), analysisAttempts: 1 });
    const ineligible = await Promise.all([
      asset(active, { analysisStatus: "idle", aiDataUse: null }),                 // not attested
      asset(active, { analysisStatus: "failed", analysisAttempts: 1 }),           // provider failure: user retry
      asset(active, { analysisStatus: "processing", analysisStartedAt: minutesAgo(10), analysisAttempts: 3 }), // exhausted
      asset(active, { analysisStatus: "processing", analysisStartedAt: new Date(), analysisAttempts: 1 }),     // live lease
      asset(active, { analysisStatus: "idle", scanVerifiedAt: new Date() }),      // normal trigger still has time
      asset(active, { analysisStatus: "idle", scanStatus: "pending", scanVerifiedAt: null }), // unscanned
      asset(suspended, { analysisStatus: "idle" }),                               // suspended organization
    ]);
    // Eight concurrent recovery ticks: each eligible file is claimed exactly once.
    const claims = (await Promise.all(Array.from({ length: 8 }, () => claimStrandedAnalysis()))).filter(Boolean);
    const second = (await Promise.all(Array.from({ length: 8 }, () => claimStrandedAnalysis()))).filter(Boolean);
    const claimed = [...claims, ...second].map(row => row!.id).sort();
    expect(claimed).toEqual([neverStarted, interrupted].sort());
    const rows = await db().select().from(uploadedAssets).where(inArray(uploadedAssets.id, [neverStarted, interrupted, ...ineligible]));
    const byId = Object.fromEntries(rows.map(row => [row.id, row]));
    expect(byId[neverStarted].analysisAttempts).toBe(1);
    expect(byId[interrupted].analysisAttempts).toBe(2);
    for (const id of ineligible) expect(byId[id].analysisStatus).not.toBe("completed");
    expect(await claimStrandedAnalysis()).toBeUndefined();

    // A superseded attempt cannot publish over the current one.
    const current = [...claims, ...second].find(row => row!.id === interrupted)!;
    await executeDocumentAnalysis({ ...current, analysisAttemptId: crypto.randomUUID() });
    expect((await db().select().from(uploadedAssets).where(eq(uploadedAssets.id, interrupted)))[0].analysisStatus).toBe("processing");
    await executeDocumentAnalysis(current);
    expect((await db().select().from(uploadedAssets).where(eq(uploadedAssets.id, interrupted)))[0].analysisStatus).toBe("completed");
  });

  it("hands a pending scan to exactly one of eight concurrent workers and skips suspended organizations", async () => {
    await db().update(uploadedAssets).set({ deletedAt: new Date() });
    const active = await org(); const suspended = await org(true);
    const pending = await asset(active, { scanStatus: "pending", scanVerifiedAt: null, scanSha256: null });
    await asset(suspended, { scanStatus: "pending", scanVerifiedAt: null, scanSha256: null });
    const jobs = (await Promise.all(Array.from({ length: 8 }, () => claimScan()))).filter(Boolean);
    expect(jobs.map(job => job!.assetId)).toEqual([pending]);
  });

  it("upserts heartbeats and loads them for the status evaluation", async () => {
    await recordHeartbeat("scan-worker", "ok", { engine: "ClamAV 1.5.4", consecutiveErrors: 0 });
    await recordHeartbeat("scan-worker", "engine_unavailable", { lastError: "clamd_unavailable", consecutiveErrors: 3 });
    const rows = (await loadHeartbeats()).filter(row => row.component === "scan-worker");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "engine_unavailable", details: { lastError: "clamd_unavailable", consecutiveErrors: 3 } });
  });

  it("runs the operations status query and reports the offline scanner with a waiting file", async () => {
    await db().update(uploadedAssets).set({ deletedAt: new Date() });
    await db().delete(operationalHeartbeats);
    const active = await org();
    await asset(active, { scanStatus: "pending", scanVerifiedAt: null, scanSha256: null });
    await db().insert(operationalHeartbeats).values({ component: "scan-worker", status: "ok", details: {}, lastSeenAt: minutesAgo(3) });
    vi.stubEnv("CRON_SECRET", "local-operations-secret-123456");
    const { GET } = await import("@/app/api/operations/status/route");
    const response = await GET(new Request("http://localhost/api/operations/status", { headers: { authorization: "Bearer local-operations-secret-123456" } }));
    const body = await response.json();
    expect(response.status).toBe(503);
    expect(body.counts.pending_scans).toBe(1);
    expect(body.scanner.state).toBe("offline");
    expect(body.reasons).toContain("scanner_offline_with_pending_files");
    vi.unstubAllEnvs();
  });
});
