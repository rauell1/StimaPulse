import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { del, put } from "@vercel/blob";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditEvents, calculationRuns, customers, proposalVideos, scenarios, sites } from "@/db/schema";
import { monthWindow } from "@/lib/billing/plans";
import { serverEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";
import { QuotaExceeded, quotaFailure, reserveUsage } from "@/lib/security/reservations";
import { createRender, getRender, type HyperframesCloudConfig } from "@/lib/video/hyperframes-cloud";
import type { ProposalVideoVariables } from "./variables";

export const VIDEO_FORMATS = ["landscape", "vertical"] as const;
export type VideoFormat = (typeof VIDEO_FORMATS)[number];
export type VideoStatus = "queued" | "rendering" | "storing" | "ready" | "failed";

/** Bump when the template's scenes or variables change. */
export const TEMPLATE_VERSION = "proposal-v1@3";
const TEMPLATE_DIR = join("services", "video-templates", "proposal-v1", "dist");
const ASPECT: Record<VideoFormat, "16:9" | "9:16"> = { landscape: "16:9", vertical: "9:16" };
const USAGE_RESOURCE = "proposal-video";
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export interface VideoView {
  format: VideoFormat;
  status: VideoStatus;
  message: string | null;
  updatedAt: string;
}

export function proposalVideosEnabled(): boolean {
  return serverEnv().PROPOSAL_VIDEOS_MODE === "hyperframes-cloud";
}

function cloudConfig(): HyperframesCloudConfig {
  const env = serverEnv();
  return { apiKey: env.HEYGEN_API_KEY!, baseUrl: env.HEYGEN_API_URL };
}

const templates = new Map<VideoFormat, Promise<Uint8Array>>();
function templateZip(format: VideoFormat): Promise<Uint8Array> {
  let zip = templates.get(format);
  if (!zip) {
    zip = readFile(join(process.cwd(), TEMPLATE_DIR, `${format}.zip`)).then((buffer) => new Uint8Array(buffer));
    templates.set(format, zip);
  }
  return zip;
}

type VideoRow = typeof proposalVideos.$inferSelect;

function view(row: VideoRow): VideoView {
  return {
    format: row.format as VideoFormat,
    status: row.status === "storing" ? "rendering" : row.status as VideoStatus,
    message: row.status === "failed" ? row.errorMessage : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function markFailed(id: string, message: string, fromStatuses: VideoStatus[]) {
  await db().update(proposalVideos)
    .set({ status: "failed", errorMessage: message, updatedAt: new Date(), completedAt: new Date() })
    .where(and(eq(proposalVideos.id, id), sql`${proposalVideos.status} IN (${sql.join(fromStatuses.map((status) => sql`${status}`), sql`,`)})`));
}

/** Returns a reserved allowance unit when the render never started. */
async function releaseUsage(organizationId: string, reservationId: string) {
  await db().execute(sql`WITH released AS (
    DELETE FROM usage_reservations WHERE id=${reservationId}::uuid AND organization_id=${organizationId}::uuid
    RETURNING organization_id,resource,"window",units
  ) UPDATE usage_counters c SET used=GREATEST(0,c.used-r.units) FROM released r
    WHERE c.organization_id=r.organization_id AND c.resource=r.resource AND c."window"=r."window"`);
}

/** Customer name for the run's project, or null for the organization's own projects. */
export async function runCustomerName(organizationId: string, runId: string): Promise<string | null> {
  const rows = await db()
    .select({ name: customers.name })
    .from(calculationRuns)
    .innerJoin(scenarios, eq(calculationRuns.scenarioId, scenarios.id))
    .innerJoin(sites, eq(scenarios.siteId, sites.id))
    .innerJoin(customers, and(eq(sites.customerId, customers.id), isNull(customers.deletedAt)))
    .where(and(eq(calculationRuns.id, runId), eq(sites.organizationId, organizationId)))
    .limit(1);
  return rows[0]?.name ?? null;
}

export type CreateOutcome =
  | { format: VideoFormat; outcome: "started" | "exists" }
  | { format: VideoFormat; outcome: "quota" | "failed"; message: string };

/**
 * Starts one render per requested format. A format that is already rendering
 * or ready is left alone; a failed one is reused. Each started render uses one
 * unit of the organization's monthly allowance, returned if it cannot start.
 */
export async function createRunVideos(input: {
  organizationId: string;
  runId: string;
  authUserId: string;
  formats: VideoFormat[];
  variables: ProposalVideoVariables;
  monthlyLimit: number;
}): Promise<CreateOutcome[]> {
  const env = serverEnv();
  const outcomes: CreateOutcome[] = [];
  for (const format of input.formats) {
    const callbackToken = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    const claimed = await db().insert(proposalVideos).values({
      organizationId: input.organizationId,
      calculationRunId: input.runId,
      format,
      status: "queued",
      templateVersion: TEMPLATE_VERSION,
      callbackToken,
      requestedBy: input.authUserId,
    }).onConflictDoUpdate({
      target: [proposalVideos.calculationRunId, proposalVideos.format],
      set: {
        status: "queued", templateVersion: TEMPLATE_VERSION, callbackToken, providerRenderId: null, objectKey: null,
        errorMessage: null, requestedBy: input.authUserId, attempts: sql`${proposalVideos.attempts}+1`,
        updatedAt: new Date(), completedAt: null,
      },
      setWhere: and(eq(proposalVideos.status, "failed"), eq(proposalVideos.organizationId, input.organizationId)),
    }).returning({ id: proposalVideos.id, attempts: proposalVideos.attempts });
    const row = claimed[0];
    if (!row) {
      outcomes.push({ format, outcome: "exists" });
      continue;
    }

    const reservationId = crypto.randomUUID();
    try {
      await reserveUsage(input.organizationId, reservationId, USAGE_RESOURCE, 1, input.monthlyLimit, monthWindow());
    } catch (error) {
      if (!quotaFailure(error) && !(error instanceof QuotaExceeded)) throw error;
      const message = "This month's video allowance is used. It renews on the first of next month.";
      await markFailed(row.id, message, ["queued"]);
      outcomes.push({ format, outcome: "quota", message });
      continue;
    }

    try {
      const renderId = await createRender(cloudConfig(), {
        projectZip: await templateZip(format),
        aspectRatio: ASPECT[format],
        variables: { ...input.variables },
        title: `${input.variables.proposalRef} ${format}`,
        callbackId: row.id,
        callbackUrl: new URL(`/api/webhooks/proposal-videos/${callbackToken}`, env.APP_BASE_URL!).toString(),
        idempotencyKey: `${row.id}-${row.attempts}`,
      });
      await db().update(proposalVideos)
        .set({ status: "rendering", providerRenderId: renderId, updatedAt: new Date() })
        .where(and(eq(proposalVideos.id, row.id), eq(proposalVideos.status, "queued")));
      await db().insert(auditEvents).values({
        organizationId: input.organizationId, authUserId: input.authUserId, action: "report.generate",
        subjectType: "calculation_run", subjectId: input.runId,
        metadata: { kind: "proposal-video", format, templateVersion: TEMPLATE_VERSION },
      });
      outcomes.push({ format, outcome: "started" });
    } catch (error) {
      logger.warn("proposal video render could not start", { videoId: row.id, reason: error instanceof Error ? error.message : "unknown" });
      const message = "The video service could not start this video. Try again in a few minutes.";
      await markFailed(row.id, message, ["queued"]);
      await releaseUsage(input.organizationId, reservationId);
      outcomes.push({ format, outcome: "failed", message });
    }
  }
  return outcomes;
}

/**
 * Brings one row up to date with HyperFrames Cloud. The provider's API is the
 * only source of truth: webhooks and page polling both land here.
 */
async function syncVideo(row: VideoRow): Promise<void> {
  if (!row.providerRenderId || (row.status !== "rendering" && row.status !== "storing")) return;
  const render = await getRender(cloudConfig(), row.providerRenderId);
  if (render.status === "queued" || render.status === "rendering") {
    await db().update(proposalVideos).set({ updatedAt: new Date() })
      .where(and(eq(proposalVideos.id, row.id), eq(proposalVideos.status, "rendering")));
    return;
  }
  if (render.status === "failed" || !render.video_url) {
    logger.warn("proposal video render failed", { videoId: row.id, reason: render.failure_message ?? "no video" });
    await markFailed(row.id, "The video could not be rendered. Try again.", ["rendering", "storing"]);
    return;
  }

  // Only one caller copies the file; a copy stuck for three minutes may be taken over.
  const claimed = await db().update(proposalVideos).set({ status: "storing", updatedAt: new Date() })
    .where(and(eq(proposalVideos.id, row.id), sql`(${proposalVideos.status}='rendering' OR (${proposalVideos.status}='storing' AND ${proposalVideos.updatedAt}<now()-interval '3 minutes'))`))
    .returning({ id: proposalVideos.id });
  if (!claimed.length) return;
  try {
    const response = await fetch(render.video_url, { signal: AbortSignal.timeout(45_000), cache: "no-store" });
    if (!response.ok) throw new Error(`video download returned ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_VIDEO_BYTES) throw new Error(`unexpected video size ${bytes.byteLength}`);
    const blob = await put(`proposal-videos/${row.organizationId}/${row.calculationRunId}/${row.id}-${row.format}.mp4`, Buffer.from(bytes), {
      access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "video/mp4", token: serverEnv().BLOB_READ_WRITE_TOKEN,
    });
    await db().update(proposalVideos)
      .set({ status: "ready", objectKey: blob.pathname, updatedAt: new Date(), completedAt: new Date() })
      .where(and(eq(proposalVideos.id, row.id), eq(proposalVideos.status, "storing")));
  } catch (error) {
    logger.warn("proposal video could not be stored", { videoId: row.id, reason: error instanceof Error ? error.message : "unknown" });
    await db().update(proposalVideos).set({ status: "rendering", updatedAt: new Date() })
      .where(and(eq(proposalVideos.id, row.id), eq(proposalVideos.status, "storing")));
  }
}

/** Completion webhook: the token finds the row, the provider API decides the outcome. */
export async function handleVideoCallback(token: string): Promise<boolean> {
  const rows = await db().select().from(proposalVideos).where(eq(proposalVideos.callbackToken, token)).limit(1);
  const row = rows[0];
  if (!row) return false;
  await syncVideo(row);
  return true;
}

/**
 * Current videos for a run. Renders whose webhook is late are checked with
 * the provider here, so a lost webhook never leaves a video rendering forever.
 */
export async function listRunVideos(organizationId: string, runId: string): Promise<VideoView[]> {
  const select = () => db().select().from(proposalVideos)
    .where(and(eq(proposalVideos.organizationId, organizationId), eq(proposalVideos.calculationRunId, runId)));
  const rows = await select();
  const now = Date.now();
  let changed = false;
  for (const row of rows) {
    const age = now - row.updatedAt.getTime();
    if (row.status === "queued" && age > 10 * 60_000) {
      await markFailed(row.id, "The video did not start. Try again.", ["queued"]);
      changed = true;
    } else if ((row.status === "rendering" || row.status === "storing") && age > 45_000 && proposalVideosEnabled()) {
      await syncVideo(row).catch((error: unknown) => {
        logger.warn("proposal video status check failed", { videoId: row.id, reason: error instanceof Error ? error.message : "unknown" });
      });
      changed = true;
    }
  }
  const current = changed ? await select() : rows;
  return current
    .sort((a, b) => VIDEO_FORMATS.indexOf(a.format as VideoFormat) - VIDEO_FORMATS.indexOf(b.format as VideoFormat))
    .map(view);
}

/** Stored file of a ready video, org-fenced. */
export async function readyVideoObject(organizationId: string, runId: string, format: VideoFormat): Promise<string | null> {
  const rows = await db().select({ objectKey: proposalVideos.objectKey }).from(proposalVideos)
    .where(and(
      eq(proposalVideos.organizationId, organizationId), eq(proposalVideos.calculationRunId, runId),
      eq(proposalVideos.format, format), eq(proposalVideos.status, "ready"),
    )).limit(1);
  return rows[0]?.objectKey ?? null;
}

/** Deletes a run's stored video files before the run (and its rows) are removed. */
export async function deleteRunVideoFiles(organizationId: string, runId: string): Promise<void> {
  const rows = await db().select({ objectKey: proposalVideos.objectKey }).from(proposalVideos)
    .where(and(eq(proposalVideos.organizationId, organizationId), eq(proposalVideos.calculationRunId, runId)));
  const keys = rows.flatMap((row) => (row.objectKey ? [row.objectKey] : []));
  if (keys.length) await del(keys, { token: serverEnv().BLOB_READ_WRITE_TOKEN });
}
