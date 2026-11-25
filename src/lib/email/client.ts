import { serverEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";
import { brandedSender, brandedSubject } from "./sender";
import { EMAIL_LOGO_CONTENT_ID, EMAIL_LOGO_PNG_BASE64 } from "./logo.generated";

/**
 * Minimal Resend client over the REST API (no SDK dependency).
 *
 * Sending is deliberately fail-soft in non-production: when RESEND_API_KEY is
 * absent the call is logged and skipped so local development and previews work
 * without secrets. In production a missing key or sender is a configuration
 * error and throws, because a silent drop of a real user's email is worse.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, e.g. List-Unsubscribe for one-click unsubscribe. */
  headers?: Record<string, string>;
  /** Provider deduplication for a specific notification attempt. */
  idempotencyKey?: string;
  /** Neon blocking webhooks have a 15-second global delivery deadline. */
  deliveryMode?: "auth-webhook";
}

export type SendEmailResult =
  | { status: "sent"; id: string }
  | { status: "skipped"; reason: string };

export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const env = serverEnv();
  // Require real email only in the main Vercel production deployment.
  // Preview deployments have NODE_ENV=production but VERCEL_ENV=preview -
  // treat those the same as development so previews never need RESEND_API_KEY.
  const isProduction =
    env.NODE_ENV === "production" &&
    env.DEPLOYMENT_TOPOLOGY !== "single-node" &&
    (!env.VERCEL_ENV || env.VERCEL_ENV === "production");

  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    const reason = !env.RESEND_API_KEY
      ? "RESEND_API_KEY is not set"
      : "EMAIL_FROM is not set";
    if (isProduction) {
      throw new Error(`Cannot send email: ${reason}.`);
    }
    logger.warn(`email skipped (${reason})`, { to: input.to });
    return { status: "skipped", reason };
  }

  const options = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from: brandedSender(env.EMAIL_FROM),
      to: input.to,
      subject: brandedSubject(input.subject),
      html: input.html,
      text: input.text,
      headers: input.headers,
      // Resend emits a MIME inline attachment linked by Content-ID. The image
      // travels with the email, including on private/protected deployments.
      ...(input.html.includes(`src="cid:${EMAIL_LOGO_CONTENT_ID}"`) ? {
        attachments: [{
          filename: "stimapulse-logo.png",
          content: EMAIL_LOGO_PNG_BASE64,
          content_type: "image/png",
          content_id: EMAIL_LOGO_CONTENT_ID,
        }],
      } : {}),
    }),
  };
  const attempts = input.deliveryMode === "auth-webhook" ? 1 : input.idempotencyKey ? 3 : 1;
  let response: Response | undefined;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      response = await fetch(RESEND_ENDPOINT, { ...options, signal: AbortSignal.timeout(input.deliveryMode === "auth-webhook" ? 5_000 : 15_000) });
    } catch {
      if (attempt === attempts - 1) throw new Error("Email delivery could not be confirmed.");
      await new Promise(resolve => setTimeout(resolve, 1_000));
      continue;
    }
    if (response.ok || attempt === attempts - 1 || (response.status !== 429 && response.status < 500)) break;
    const retryAfter = response.headers.get("retry-after");
    const seconds = retryAfter === null ? 1 : /^\d+$/.test(retryAfter) ? Number(retryAfter) : Math.max(0, (Date.parse(retryAfter) - Date.now()) / 1000);
    if (seconds > 5) break; // Surface long provider backoff instead of exceeding the serverless request budget.
    await response.body?.cancel();
    await new Promise(resolve => setTimeout(resolve, Number.isFinite(seconds) ? Math.max(1, seconds) * 1000 : 1_000));
  }
  if (!response) throw new Error("Email delivery could not be confirmed.");

  if (!response.ok) {
    // Resend returns a JSON error body; never log the recipient's content.
    await response.body?.cancel();
    logger.error("email send failed", {
      status: response.status,
    });
    throw new Error(`Email send failed with status ${response.status}.`);
  }

  const body = (await response.json()) as { id?: string };
  return { status: "sent", id: body.id ?? "" };
}
