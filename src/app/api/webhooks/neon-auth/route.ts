import { authenticateEmailWebhook, AuthWebhookError } from "@/lib/email/neon-auth-webhook";
import { renderAuthenticationEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/client";
import { publicAppOrigin } from "@/lib/config/public-origin";
import { logger } from "@/lib/observability/logger";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;
export async function POST(request: Request) {
  try {
    const reader = request.body?.getReader();
    if (!reader) return Response.json({ error: "Missing event." }, { status: 400 });
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.length;
      if (size > 32_768) { await reader.cancel(); return Response.json({ error: "Event too large." }, { status: 413 }); }
      chunks.push(value);
    }
    const event = await authenticateEmailWebhook(Buffer.concat(chunks).toString("utf8"), request.headers);
    if (new Date(event.expiresAt).getTime() <= Date.now()) return Response.json({ success: true, expired: true });
    const result = await sendEmail({ to: event.email, ...renderAuthenticationEmail({ ...event, baseUrl: publicAppOrigin() }), idempotencyKey: `neon-auth-email/${event.eventId}`, deliveryMode: "auth-webhook" });
    if (result.status !== "sent") throw new Error();
    return Response.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthWebhookError) return Response.json({ error: error.message }, { status: error.status });
    // Never log webhook bodies, addresses, verification codes or reset tokens.
    logger.error("authentication email delivery unavailable");
    return Response.json({ error: "StimaPulse email delivery is unavailable." }, { status: 503 });
  }
}
