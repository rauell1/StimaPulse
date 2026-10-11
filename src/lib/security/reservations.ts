import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { utcDayStart } from "./quota-window";
export class QuotaExceeded extends Error {}
/** Runs in the same HTTP batch transaction as the business record/outbox. */
export function usageReservationQuery(organizationId: string, id: string, resource: string, units: number, limit: number, window = utcDayStart().toISOString().slice(0,10)) {
  if (!Number.isSafeInteger(units) || units<1 || !Number.isSafeInteger(limit) || limit<units) throw new QuotaExceeded("Usage limit reached or not configured.");
  return sql`WITH reservation AS (
    INSERT INTO usage_reservations (id,organization_id,resource,"window",units)
    VALUES (${id}::uuid,${organizationId}::uuid,${resource},${window},${units})
    ON CONFLICT (id) DO NOTHING RETURNING units
  ), counter AS (
    INSERT INTO usage_counters (organization_id,resource,"window",used)
    SELECT ${organizationId}::uuid,${resource},${window},units FROM reservation
    ON CONFLICT (organization_id,resource,"window") DO UPDATE SET used=usage_counters.used+EXCLUDED.used
    WHERE usage_counters.used+EXCLUDED.used<=${limit} RETURNING used
  ) SELECT 1 / CASE WHEN (EXISTS(SELECT 1 FROM reservation) AND NOT EXISTS(SELECT 1 FROM counter))
    OR EXISTS(SELECT 1 FROM usage_reservations WHERE id=${id}::uuid AND (organization_id<>${organizationId}::uuid OR resource<>${resource} OR units<>${units}))
    THEN 0 ELSE 1 END AS admitted`;
}
export function reserveUsage(organizationId:string,id:string,resource:string,units:number,limit:number,window?:string) {
  return db().execute(usageReservationQuery(organizationId,id,resource,units,limit,window));
}
export function quotaFailure(error: unknown): boolean {
  for(let i=0; error && typeof error==='object' && i<8; i++) {
    if ('code' in error && error.code==='22012') return true;
    error='cause' in error ? error.cause : undefined;
  }
  return false;
}
