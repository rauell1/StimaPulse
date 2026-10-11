import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
/** Additive migration rollout: existing customers keep working before migration. */
export async function customerWorkflowsAvailable() {
  const result = await db().execute(sql`SELECT to_regclass('public.team_invitations') IS NOT NULL AND to_regclass('public.support_tickets') IS NOT NULL AS ready`);
  return result.rows[0]?.ready === true;
}
