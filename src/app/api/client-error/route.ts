import { NextResponse, type NextRequest } from "next/server";
import { logger } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";

/**
 * Client-side error beacon. Browser errors never reach server logs on
 * their own; the route error boundary posts a minimal, redacted report
 * here so production client crashes become observable. Body is size- and
 * shape-limited; nothing is stored, only logged.
 */
export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    if (raw.length > 4_096) {
      return NextResponse.json({ ok: false }, { status: 413 });
    }
    const body = JSON.parse(raw) as Record<string, unknown>;
    logger.error("client-error", {
      digest: typeof body.digest === "string" ? body.digest.slice(0, 100) : null,
      message: typeof body.message === "string" ? body.message.slice(0, 500) : null,
      stackTop: typeof body.stackTop === "string" ? body.stackTop.slice(0, 300) : null,
      path: typeof body.path === "string" ? body.path.slice(0, 200) : null,
      userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
    });
  } catch {
    // Malformed beacons are dropped silently — this endpoint must never throw.
  }
  return NextResponse.json({ ok: true });
}
