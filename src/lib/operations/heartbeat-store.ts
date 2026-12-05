import "server-only";
import { db } from "@/db";
import { operationalHeartbeats } from "@/db/schema";
import { logger } from "@/lib/observability/logger";
import type { HeartbeatRow } from "./heartbeat";
import { recordHeartbeatInCache } from "./status-cache";

/** Best effort: a heartbeat write failure must never block scanning or maintenance. */
export async function recordHeartbeat(component: string, status: string, details: Record<string, unknown>) {
  try {
    const lastSeenAt = new Date();
    await db().insert(operationalHeartbeats).values({ component, status, details, lastSeenAt })
      .onConflictDoUpdate({ target: operationalHeartbeats.component, set: { status, details, lastSeenAt } });
    await recordHeartbeatInCache(component, status, lastSeenAt);
  } catch (error) {
    logger.warn("operational heartbeat write failed", { component, message: error instanceof Error ? error.message : "unknown" });
  }
}

export async function loadHeartbeats(): Promise<HeartbeatRow[]> {
  const rows = await db().select().from(operationalHeartbeats);
  return rows.map(row => ({ ...row, details: (row.details ?? {}) as Record<string, unknown> }));
}
