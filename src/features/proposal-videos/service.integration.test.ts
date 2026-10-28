/**
 * Proposal video lifecycle on a disposable local PostgreSQL with all migrations
 * applied. Opt-in: LOCAL_POSTGRES_URL must point at a loopback database.
 * HyperFrames Cloud and Blob are faked; the claims, allowance and races are real SQL.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.LOCAL_POSTGRES_URL;
const loopback = Boolean(url && /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url));

const mocks = vi.hoisted(() => ({
  createRender: vi.fn(),
  getRender: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  env: { PROPOSAL_VIDEOS_MODE: "hyperframes-cloud", HEYGEN_API_KEY: "hg_test", HEYGEN_API_URL: "https://api.example.test", APP_BASE_URL: "https://app.example.test", BLOB_READ_WRITE_TOKEN: "blob_test" },
}));
vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const postgres = (await import("postgres")).default;
  const schema = await import("@/db/schema");
  const real = drizzle(postgres(process.env.LOCAL_POSTGRES_URL ?? "postgres://invalid@127.0.0.1:1/none", { max: 10 }), { schema });
  const wrapped = new Proxy(real, { get(target, property, receiver) {
    if (property === "execute") return async (query: Parameters<typeof real.execute>[0]) => ({ rows: Array.from(await target.execute(query)) });
    return Reflect.get(target, property, receiver);
  } });
  return { db: () => wrapped };
});
vi.mock("@/lib/config/env", () => ({ serverEnv: () => mocks.env }));
vi.mock("@/lib/video/hyperframes-cloud", () => ({ createRender: mocks.createRender, getRender: mocks.getRender }));
vi.mock("@vercel/blob", () => ({ put: mocks.put, del: mocks.del }));

describe.skipIf(!loopback)("proposal videos on real PostgreSQL", async () => {
  const { db } = await import("@/db");
  const { sql } = await import("drizzle-orm");
  const { assumptionSets, calculationRuns, organizations, proposalVideos, scenarios, sites } = await import("@/db/schema");
  const { baseFixture } = await import("@/domain/engine/fixtures");
  const service = await import("./service");
  const org = crypto.randomUUID(), other = crypto.randomUUID();
  const variables = {
    customerName: "Amani", siteName: "Thika", currency: "KES", monthlyKwh: 1, monthlyBill: 1, pvKwp: 1, panelCount: 1, batteryKwh: 0,
    inverterKw: 1, upfrontCost: 1, year1Savings: 1, paybackYears: 1, paybackText: "", tariffSource: "KPLC", tariffDate: "2026",
    runDate: "21 Oct 2026", contactName: "Wanjiku", contactDetail: "a@example.test", proposalRef: "SP-1",
  };

  async function newRun(): Promise<string> {
    const site = crypto.randomUUID(), scenario = crypto.randomUUID(), assumption = crypto.randomUUID(), run = crypto.randomUUID();
    const inputs = baseFixture();
    await db().insert(sites).values({ id: site, organizationId: org, name: `Video site ${site}`, countryCode: "KE", timezone: "Africa/Nairobi" });
    await db().insert(scenarios).values({ id: scenario, siteId: site, name: "Video scenario" });
    await db().insert(assumptionSets).values({ id: assumption, scenarioId: scenario, version: 1, schemaVersion: inputs.schemaVersion, data: { previewInputs: inputs }, createdBy: "fixture" });
    await db().insert(calculationRuns).values({ id: run, scenarioId: scenario, assumptionSetId: assumption, engineName: "fixture", engineVersion: "fixture", schemaVersion: inputs.schemaVersion, authority: "authoritative", inputs, requestedBy: "fixture" });
    return run;
  }
  const create = (runId: string, formats: ("landscape" | "vertical")[], monthlyLimit = 60) =>
    service.createRunVideos({ organizationId: org, runId, authUserId: "fixture-user", formats, variables, monthlyLimit });
  const used = async () => Number((await db().execute(sql`SELECT coalesce(sum(used),0)::int AS n FROM usage_counters WHERE organization_id=${org}::uuid AND resource='proposal-video'`)).rows[0].n);
  const rowsFor = (runId: string) => db().select().from(proposalVideos).where(sql`${proposalVideos.calculationRunId}=${runId}::uuid`);

  beforeAll(async () => {
    await db().insert(organizations).values([{ id: org, name: "Video test" }, { id: other, name: "Video foreign" }]);
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    await db().execute(sql`DELETE FROM usage_counters WHERE organization_id=${org}::uuid`);
    await db().execute(sql`DELETE FROM usage_reservations WHERE organization_id=${org}::uuid`);
    let n = 0;
    mocks.createRender.mockImplementation(async () => `hfr_${++n}`);
    mocks.put.mockImplementation(async (pathname: string) => ({ pathname }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]))));
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await db().execute(sql`DELETE FROM organizations WHERE id IN (${org}::uuid, ${other}::uuid)`);
  });

  it("starts one render per format when the button is pressed several times at once", async () => {
    const run = await newRun();
    const results = await Promise.all(Array.from({ length: 5 }, () => create(run, ["vertical"])));
    expect(results.flat().filter((r) => r.outcome === "started")).toHaveLength(1);
    expect(mocks.createRender).toHaveBeenCalledTimes(1);
    expect(await used()).toBe(1);
    const [row] = await rowsFor(run);
    expect(row).toMatchObject({ status: "rendering", providerRenderId: "hfr_1", format: "vertical" });
    expect(mocks.createRender.mock.calls[0][1]).toMatchObject({ aspectRatio: "9:16", idempotencyKey: `${row.id}-1`, callbackUrl: `https://app.example.test/api/webhooks/proposal-videos/${row.callbackToken}` });
  });

  it("stops at the monthly allowance", async () => {
    const run = await newRun();
    const outcomes = await create(run, ["vertical", "landscape"], 1);
    expect(outcomes.map((o) => o.outcome)).toEqual(["started", "quota"]);
    expect(await used()).toBe(1);
    const landscape = (await rowsFor(run)).find((r) => r.format === "landscape");
    expect(landscape).toMatchObject({ status: "failed", errorMessage: expect.stringContaining("allowance") });
  });

  it("returns the allowance when the render cannot start, and reuses the row on retry", async () => {
    const run = await newRun();
    mocks.createRender.mockRejectedValueOnce(new Error("provider down"));
    expect((await create(run, ["landscape"]))[0].outcome).toBe("failed");
    expect(await used()).toBe(0);
    const [failed] = await rowsFor(run);
    expect(failed.status).toBe("failed");
    expect((await create(run, ["landscape"]))[0].outcome).toBe("started");
    const [retried] = await rowsFor(run);
    expect(retried).toMatchObject({ id: failed.id, status: "rendering", attempts: 2 });
    expect(retried.callbackToken).not.toBe(failed.callbackToken);
    expect(await used()).toBe(1);
  });

  it("stores a finished video once even when callbacks race", async () => {
    const run = await newRun();
    await create(run, ["vertical"]);
    const [row] = await rowsFor(run);
    mocks.getRender.mockResolvedValue({ render_id: "hfr_1", status: "completed", video_url: "https://cdn.example.test/v.mp4" });
    const found = await Promise.all(Array.from({ length: 4 }, () => service.handleVideoCallback(row.callbackToken)));
    expect(found.every(Boolean)).toBe(true);
    expect(mocks.put).toHaveBeenCalledTimes(1);
    expect(mocks.put.mock.calls[0][0]).toBe(`proposal-videos/${org}/${run}/${row.id}-vertical.mp4`);
    expect(mocks.put.mock.calls[0][2]).toMatchObject({ access: "private" });
    expect((await service.listRunVideos(org, run))[0]).toMatchObject({ format: "vertical", status: "ready" });
    expect(await service.readyVideoObject(org, run, "vertical")).toBe(`proposal-videos/${org}/${run}/${row.id}-vertical.mp4`);
    expect(await service.readyVideoObject(other, run, "vertical")).toBeNull();
  });

  it("keeps a render going while the provider is still working, and fails it when the provider does", async () => {
    const run = await newRun();
    await create(run, ["landscape"]);
    const [row] = await rowsFor(run);
    mocks.getRender.mockResolvedValueOnce({ render_id: "hfr_1", status: "rendering" });
    await service.handleVideoCallback(row.callbackToken);
    expect((await rowsFor(run))[0].status).toBe("rendering");
    mocks.getRender.mockResolvedValueOnce({ render_id: "hfr_1", status: "failed", failure_message: "bad frame" });
    await service.handleVideoCallback(row.callbackToken);
    expect((await service.listRunVideos(org, run))[0]).toMatchObject({ status: "failed", message: "The video could not be rendered. Try again." });
  });

  it("checks late renders with the provider when the page asks for status", async () => {
    const run = await newRun();
    await create(run, ["vertical"]);
    await db().execute(sql`UPDATE proposal_videos SET updated_at=now()-interval '2 minutes' WHERE calculation_run_id=${run}::uuid`);
    mocks.getRender.mockResolvedValue({ render_id: "hfr_1", status: "completed", video_url: "https://cdn.example.test/v.mp4" });
    expect((await service.listRunVideos(org, run))[0].status).toBe("ready");
  });

  it("gives up on a render that never started", async () => {
    const run = await newRun();
    await db().insert(proposalVideos).values({ organizationId: org, calculationRunId: run, format: "vertical", status: "queued", templateVersion: "t", callbackToken: crypto.randomUUID(), requestedBy: "fixture", updatedAt: new Date(Date.now() - 11 * 60_000) });
    expect((await service.listRunVideos(org, run))[0]).toMatchObject({ status: "failed", message: "The video did not start. Try again." });
  });

  it("does not show one organization's videos to another and ignores unknown callbacks", async () => {
    const run = await newRun();
    await create(run, ["vertical"]);
    expect(await service.listRunVideos(other, run)).toEqual([]);
    expect(await service.handleVideoCallback("unknown-token")).toBe(false);
  });

  it("deletes a run's stored files", async () => {
    const run = await newRun();
    await create(run, ["vertical"]);
    mocks.getRender.mockResolvedValue({ render_id: "hfr_1", status: "completed", video_url: "https://cdn.example.test/v.mp4" });
    await service.handleVideoCallback((await rowsFor(run))[0].callbackToken);
    await service.deleteRunVideoFiles(org, run);
    expect(mocks.del).toHaveBeenCalledWith([expect.stringContaining(`proposal-videos/${org}/${run}/`)], { token: "blob_test" });
  });
});
