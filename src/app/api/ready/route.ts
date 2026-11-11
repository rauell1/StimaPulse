import { neon } from "@neondatabase/serverless";
import { apiOk, apiError } from "@/lib/api/responses";
import { parseServerEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";

/**
 * Readiness probe: 200 only when required configuration is valid and the
 * database answers. Reports dependency names and pass/fail only - never
 * values, connection strings, or error internals.
 */

export const dynamic = "force-dynamic";

const DB_CHECK_TIMEOUT_MS = 3_000;

async function checkDatabase(url: string): Promise<"ok" | "failed"> {
  try {
    const result = await Promise.race([
      neon(url)`select 1 as ok`,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), DB_CHECK_TIMEOUT_MS),
      ),
    ]);
    return Array.isArray(result) && result.length === 1 ? "ok" : "failed";
  } catch (error) {
    logger.warn("readiness: database check failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return "failed";
  }
}

export async function GET() {
  const checks: Record<string, "ok" | "failed"> = {};

  let databaseUrl: string | undefined;
  try {
    databaseUrl = parseServerEnv(process.env).DATABASE_URL;
    checks.environment = "ok";
  } catch {
    checks.environment = "failed";
  }

  checks.database = databaseUrl ? await checkDatabase(databaseUrl) : "failed";

  const ready = Object.values(checks).every((state) => state === "ok");
  if (!ready) {
    return apiError(503, "not_ready", "A required dependency is unavailable.");
  }
  // Optional dependency, reported but never failing readiness: without the
  // hourly solar service, saved runs use the seasonal estimate instead of
  // site weather. Configuration only (a name, never the URL or token).
  const env = process.env;
  const optional = {
    solarScience: env.SOLAR_SCIENCE_SERVICE_URL && env.DECISION_SERVICE_TOKEN ? "configured" : "not_configured",
  } as const;
  return apiOk({ status: "ready", checks, optional });
}
