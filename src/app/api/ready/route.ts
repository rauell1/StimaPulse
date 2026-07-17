import { apiOk, apiError } from "@/lib/api/responses";
import { parseServerEnv } from "@/lib/config/env";

/**
 * Readiness probe: 200 only when required configuration is present and valid.
 * Reports dependency names and pass/fail only — never values, connection
 * strings, or error internals.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, "ok" | "failed"> = {};

  try {
    parseServerEnv(process.env);
    checks.environment = "ok";
  } catch {
    checks.environment = "failed";
  }

  const ready = Object.values(checks).every((state) => state === "ok");
  if (!ready) {
    return apiError(503, "not_ready", "Required configuration is missing.");
  }
  return apiOk({ status: "ready", checks });
}
