import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { operationalHeartbeats } from "@/db/schema";
import { runtimeConfig } from "@/lib/config/runtime";
import { latestKplcSnapshot } from "./kplc-store";
import { kplcStatus } from "./kplc-status";
import { KPLC_SCAN_COMPONENT } from "./stimatracker-parser";

export async function loadKplcStatus() {
  const [rows, current] = await Promise.all([
    db().select().from(operationalHeartbeats).where(eq(operationalHeartbeats.component, KPLC_SCAN_COMPONENT)).limit(1),
    latestKplcSnapshot(),
  ]);
  const row = rows[0];
  return kplcStatus(row ? { ...row, details: row.details as Record<string, unknown> } : undefined,
    current, Boolean(runtimeConfig().CRON_SECRET));
}
