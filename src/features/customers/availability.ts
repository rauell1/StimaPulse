import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Whether the customers migration (0039) has been applied to this database.
 *
 * Application deploys and database releases run separately, so code that
 * uses customers can reach production first. Until the table and the
 * sites.customer_id column exist, every customer feature stays off and
 * project queries skip the join, so the workspace keeps working. Once the
 * migration lands this turns true within a minute, with no redeploy.
 */
const RECHECK_MS = 60_000;
let ready = false;
let checkedAt = 0;

export async function customersReady(): Promise<boolean> {
  if (ready) return true;
  if (Date.now() - checkedAt < RECHECK_MS) return false;
  checkedAt = Date.now();
  try {
    const result = await db().execute(sql`
      SELECT to_regclass('public.customers') IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'sites' AND column_name = 'customer_id'
        ) AS ok`);
    ready = Boolean((result.rows[0] as { ok?: boolean } | undefined)?.ok);
  } catch {
    ready = false;
  }
  return ready;
}

export const CUSTOMERS_NOT_READY = "Customers are being set up. Please try again in a few minutes.";
