import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import { serverEnv } from "@/lib/config/env";
import * as schema from "./schema";

/**
 * Application database client.
 *
 * - On Neon (or DATABASE_DRIVER=neon-http), uses Neon's HTTP driver suited to
 *   serverless workers with no socket pool to exhaust.
 * - On local/standard PostgreSQL (localhost, 127.0.0.1, or DATABASE_DRIVER=postgres),
 *   uses postgres.js via drizzle-orm/postgres-js with a thin compatibility wrapper
 *   so `.execute().rows` and `.batch([...])` work identically from laptop to cloud.
 */

type NeonDb = ReturnType<typeof createNeonDb>;

function createNeonDb(url: string) {
  const client = neon(url);
  return drizzle({ client, schema });
}

function shouldUseLocalPostgres(url: string, driver: "auto" | "neon-http" | "postgres"): boolean {
  if (driver === "postgres") return true;
  if (driver === "neon-http") return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "postgres" || host === "db";
  } catch {
    return false;
  }
}

function createLocalPostgresDb(url: string): NeonDb {
  // Dynamically require so Cloudflare Workers bundles never pull TCP postgres.js
  // when running against Neon HTTP.
  const req = eval("require") as NodeRequire;
  // postgres 4 is ESM-only: require() returns the module namespace, whose
  // default export is the client factory (postgres 3 returned it directly).
  const postgresModule = req("postgres") as typeof import("postgres") | { default: typeof import("postgres").default };
  const postgres = ("default" in postgresModule ? postgresModule.default : postgresModule) as typeof import("postgres").default;
  const { drizzle: drizzlePg } = req("drizzle-orm/postgres-js") as typeof import("drizzle-orm/postgres-js");
  const client = postgres(url, { max: 10 });
  const pgDb = drizzlePg(client, { schema });

  return new Proxy(pgDb as unknown as NeonDb, {
    get(target, prop, receiver) {
      if (prop === "execute") {
        return async (query: Parameters<NeonDb["execute"]>[0]) => {
          const result = await pgDb.execute(query as Parameters<typeof pgDb.execute>[0]);
          const rows = Array.isArray(result) ? result : [];
          return { rows, rowCount: rows.length };
        };
      }
      if (prop === "batch") {
        return async (queries: readonly Promise<unknown>[]) => {
          const results: unknown[] = [];
          for (const query of queries) {
            results.push(await query);
          }
          return results;
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

let cached: NeonDb | undefined;

function createDb(): NeonDb {
  const env = serverEnv();
  if (shouldUseLocalPostgres(env.DATABASE_URL, env.DATABASE_DRIVER)) {
    return createLocalPostgresDb(env.DATABASE_URL);
  }
  return createNeonDb(env.DATABASE_URL);
}

export function db(): NeonDb {
  cached ??= createDb();
  return cached;
}

export type Database = ReturnType<typeof db>;
export * as tables from "./schema";
