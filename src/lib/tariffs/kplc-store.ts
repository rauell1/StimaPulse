import "server-only";
import { Redis } from "@upstash/redis";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { regionalPresets } from "@/db/schema";
import { APPROVED_REGIONAL_TARIFFS, KPLC_STANDARD_SURCHARGES_EFFECTIVE_FROM } from "@/domain/tariffs";
import { runtimeConfig } from "@/lib/config/runtime";
import { logger } from "@/lib/observability/logger";
import { markOperationsDirty } from "@/lib/operations/status-cache";
import { KPLC_SCAN_COMPONENT, KPLC_SNAPSHOT_SLUG, kplcSnapshotSchema, type KplcSnapshot } from "./stimatracker-parser";
import type { KplcSyncStore } from "./kplc-sync";

export const KPLC_LATEST_CACHE_KEY = "stimapulse:tariffs:kplc-latest";
const KPLC_LATEST_TTL_SECONDS = 6 * 60 * 60;

type CachedKplcEntry = { present: true; version: number; data: KplcSnapshot } | { present: false };

function tariffRedis(): Redis | null {
  try {
    const config = runtimeConfig();
    if (!config.UPSTASH_REDIS_REST_URL || !config.UPSTASH_REDIS_REST_TOKEN) return null;
    return new Redis({ url: config.UPSTASH_REDIS_REST_URL, token: config.UPSTASH_REDIS_REST_TOKEN });
  } catch {
    return null;
  }
}

async function latestKplcSnapshotFromDb() {
  const [row] = await db().select({ version: regionalPresets.version, data: regionalPresets.data }).from(regionalPresets)
    .where(and(eq(regionalPresets.slug, KPLC_SNAPSHOT_SLUG), eq(regionalPresets.countryCode, "KE")))
    .orderBy(desc(regionalPresets.version)).limit(1);
  if (!row) return null;
  return { version: row.version, data: kplcSnapshotSchema.parse(row.data) };
}

export async function latestKplcSnapshot() {
  const client = tariffRedis();
  if (client) {
    try {
      const cached = await client.get<CachedKplcEntry | string>(KPLC_LATEST_CACHE_KEY);
      if (cached) {
        const parsed: CachedKplcEntry = typeof cached === "string" ? JSON.parse(cached) : cached;
        if (!parsed.present) return null;
        return { version: parsed.version, data: kplcSnapshotSchema.parse(parsed.data) };
      }
    } catch {
      // Fall through to Postgres when Redis is unavailable or stale.
    }
  }
  const snapshot = await latestKplcSnapshotFromDb();
  if (client) {
    try {
      const entry: CachedKplcEntry = snapshot
        ? { present: true, version: snapshot.version, data: snapshot.data }
        : { present: false };
      await client.set(KPLC_LATEST_CACHE_KEY, JSON.stringify(entry), { ex: KPLC_LATEST_TTL_SECONDS });
    } catch {
      // Best effort cache write.
    }
  }
  return snapshot;
}

export const kplcSyncStore: KplcSyncStore = {
  async begin(runId, startedAt) {
    const details = JSON.stringify({ runId, startedAt: startedAt.toISOString() });
    // Durable lease across instances. Expired leases recover after two minutes.
    const result = await db().execute(sql`
      INSERT INTO operational_heartbeats (component, status, details, last_seen_at)
      VALUES (${KPLC_SCAN_COMPONENT}, 'running', ${details}::jsonb, ${startedAt})
      ON CONFLICT (component) DO UPDATE SET status='running', last_seen_at=EXCLUDED.last_seen_at,
        details=(operational_heartbeats.details - 'lastError') || EXCLUDED.details
      WHERE operational_heartbeats.status <> 'running'
         OR operational_heartbeats.last_seen_at < ${new Date(startedAt.getTime() - 120_000)}
      RETURNING component`);
    return result.rows.length > 0;
  },
  latest: latestKplcSnapshotFromDb,
  async finish(runId, snapshot, changed, version) {
    const details = JSON.stringify({ runId, lastSuccessfulAt: snapshot.capturedAt, pricesChanged: changed,
      version, tariffCount: snapshot.profiles.length, monthlyChargesUpdated: snapshot.monthlyUpdated });
    if (!changed) {
      const result = await db().execute(sql`UPDATE operational_heartbeats
        SET status='ok', last_seen_at=now(), details=(details - 'lastError') || ${details}::jsonb
        WHERE component=${KPLC_SCAN_COMPONENT} AND status='running' AND details->>'runId'=${runId}
        RETURNING component`);
      return result.rows.length > 0;
    }
    // Publication and success proof are atomic; an expired worker cannot publish over its replacement.
    const result = await db().execute(sql`
      WITH owned AS (
        UPDATE operational_heartbeats SET status='ok', last_seen_at=now(),
          details=(details - 'lastError') || ${details}::jsonb
        WHERE component=${KPLC_SCAN_COMPONENT} AND status='running' AND details->>'runId'=${runId}
        RETURNING component
      )
      INSERT INTO regional_presets (slug, version, country_code, utility, currency,
        nominal_voltage_v, frequency_hz, data, source, source_url, last_reviewed, completeness)
      SELECT ${KPLC_SNAPSHOT_SLUG}, ${version}, 'KE', 'KPLC', 'KES', 240, 50,
        ${JSON.stringify(snapshot)}::jsonb, 'Trusted StimaTracker automatic tariff import',
        'https://www.stimatracker.com/', ${snapshot.capturedAt.slice(0, 10)}::date, 'complete'
      FROM owned RETURNING id`);
    if (result.rows.length > 0) {
      const client = tariffRedis();
      if (client) await client.del(KPLC_LATEST_CACHE_KEY).catch(() => undefined);
    }
    return result.rows.length > 0;
  },
  async fail(runId, code) {
    await db().execute(sql`UPDATE operational_heartbeats SET status='failed', last_seen_at=now(),
      details=details || ${JSON.stringify({ lastError: code })}::jsonb
      WHERE component=${KPLC_SCAN_COMPONENT} AND status='running' AND details->>'runId'=${runId}`);
    await markOperationsDirty();
  },
};

/** Durable per-request read: all Vercel instances see published prices without local cache invalidation. */
export async function loadKplcCatalog() {
  try {
    const current = await latestKplcSnapshot();
    if (current) return { profiles: current.data.profiles.map(profile => ({ ...profile, version: current.version })),
      source: "stimatracker" as const, updatedAt: current.data.capturedAt,
      surchargesEffectiveFrom: current.data.surchargesEffectiveFrom };
    return { profiles: [...APPROVED_REGIONAL_TARIFFS], source: "built_in" as const, updatedAt: null,
      surchargesEffectiveFrom: KPLC_STANDARD_SURCHARGES_EFFECTIVE_FROM };
  } catch {
    logger.warn("KPLC tariff catalog unavailable; using bundled dated prices");
    return { profiles: [...APPROVED_REGIONAL_TARIFFS], source: "unavailable" as const, updatedAt: null,
      surchargesEffectiveFrom: KPLC_STANDARD_SURCHARGES_EFFECTIVE_FROM };
  }
}
