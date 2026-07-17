import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import { serverEnv } from "@/lib/config/env";
import * as schema from "./schema";

/**
 * Application database client. Uses the pooled DATABASE_URL over Neon's
 * HTTP driver — suited to serverless request lifecycles (no socket pool to
 * exhaust). Migrations do NOT go through here; drizzle-kit uses
 * DATABASE_URL_UNPOOLED (see drizzle.config.ts).
 */

let cached: ReturnType<typeof createDb> | undefined;

function createDb() {
  const client = neon(serverEnv().DATABASE_URL);
  return drizzle({ client, schema });
}

export function db() {
  cached ??= createDb();
  return cached;
}

export type Database = ReturnType<typeof db>;
export * as tables from "./schema";
