import "server-only";
import { createPublicKey, verify } from "node:crypto";
import { z } from "zod";
import { serverEnv } from "@/lib/config/env";
import { publicAppOrigin } from "@/lib/config/public-origin";

export class AuthWebhookError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const types = z.enum(["sign-in", "email-verification", "forget-password"]);
const envelope = z.object({ event_id: z.uuid(), user: z.object({ email: z.email() }),
  event_type: z.enum(["send.otp", "send.magic_link"]),
  event_data: z.object({ expires_at: z.iso.datetime({ offset: true }), otp_code: z.string().regex(/^\d{6}$/).optional(), otp_type: types.optional(), link_type: types.optional(), link_url: z.url().optional(), delivery_preference: z.enum(["email", "sms"]).optional() }),
});
const keySchema = z.object({ kid: z.string(), kty: z.literal("OKP"), crv: z.literal("Ed25519"), x: z.string() }).passthrough();
const keysSchema = z.object({ keys: z.array(z.unknown()) });
let cached: { url: string; until: number; keys: z.infer<typeof keySchema>[] } | undefined;

let refreshing: { url: string; promise: Promise<z.infer<typeof keySchema>[]> } | undefined;
let refreshUrl = "";
let refreshNotBefore = 0;

async function signingKey(url: string, kid: string) {
  if (cached?.url === url && cached.until > Date.now()) {
    const key = cached.keys.find(key => key.kid === kid);
    if (key) return key;
  }
  let pending = refreshing?.url === url ? refreshing.promise : undefined;
  if (!pending) {
    // Unknown attacker-supplied kids cannot force a fresh lookup on every call.
    if (refreshUrl === url && Date.now() < refreshNotBefore) throw new AuthWebhookError(503, "Signing key refresh is temporarily deferred.");
    refreshUrl = url; refreshNotBefore = Date.now() + 5_000;
    pending = (async () => {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(3_000),
          redirect: "manual",
          headers: { "Cache-Control": "no-cache" },
        });
        if (!response.ok) throw new Error();
        const data = keysSchema.parse(await response.json());
        const keys = data.keys.flatMap(key => { const parsed = keySchema.safeParse(key); return parsed.success ? [parsed.data] : []; });
        cached = { url, until: Date.now() + 300_000, keys };
        return keys;
      } catch { throw new AuthWebhookError(503, "Authentication email verification is unavailable."); }
    })();
    refreshing = { url, promise: pending };
  }
  try {
    const keys = await pending;
    const key = keys.find(key => key.kid === kid);
    if (!key) throw new AuthWebhookError(401, "Unrecognized signing key.");
    return key;
  } finally { if (refreshing?.promise === pending) refreshing = undefined; }
}

/** Verify Neon's documented detached Ed25519 JWS over the exact raw body. */
export async function authenticateEmailWebhook(raw: string, headers: Headers) {
  const stamp = headers.get("x-neon-timestamp") ?? "";
  const kid = headers.get("x-neon-signature-kid") ?? "";
  const signature = headers.get("x-neon-signature") ?? "";
  if (!/^\d{13}$/.test(stamp) || !kid || kid.length > 200 || Date.now() - Number(stamp) > 300_000 || Number(stamp) - Date.now() > 60_000) throw new AuthWebhookError(401, "Invalid webhook authentication.");
  const parts = signature.split(".");
  if (parts.length !== 3 || parts[1] !== "" || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[2])) throw new AuthWebhookError(401, "Invalid signature.");
  let protectedHeader;
  try { protectedHeader = JSON.parse(Buffer.from(parts[0], "base64url").toString()); } catch { throw new AuthWebhookError(401, "Invalid signature."); }
  if (protectedHeader?.alg !== "EdDSA" || protectedHeader?.kid !== kid || protectedHeader?.crit || protectedHeader?.b64 === false) throw new AuthWebhookError(401, "Unsupported signature.");
  const baseUrl = serverEnv().NEON_AUTH_BASE_URL;
  if (!baseUrl) throw new AuthWebhookError(503, "Authentication email configuration is unavailable.");
  const authUrl = new URL(baseUrl);
  if (authUrl.protocol !== "https:" || authUrl.username || authUrl.password) throw new AuthWebhookError(503, "Authentication email configuration is unavailable.");
  const jwksUrl = `${authUrl.href.replace(/\/$/, "")}/.well-known/jwks.json`;
  const jwk = await signingKey(jwksUrl, kid);
  const payload = Buffer.from(`${stamp}.${Buffer.from(raw).toString("base64url")}`).toString("base64url");
  if (!verify(null, Buffer.from(`${parts[0]}.${payload}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(parts[2], "base64url"))) throw new AuthWebhookError(401, "Invalid signature.");
  let event;
  try { event = envelope.parse(JSON.parse(raw)); } catch { throw new AuthWebhookError(400, "Unsupported email event."); }
  if (headers.get("x-neon-event-id") !== event.event_id || headers.get("x-neon-event-type") !== event.event_type) throw new AuthWebhookError(401, "Event identity mismatch.");
  const data = event.event_data;
  const type = event.event_type === "send.otp" ? data.otp_type : data.link_type;
  if (!type || (event.event_type === "send.otp" && (!data.otp_code || data.delivery_preference === "sms")) || (event.event_type === "send.magic_link" && !data.link_url)) throw new AuthWebhookError(400, "Unsupported email event.");
  if (data.link_url) {
    const link = new URL(data.link_url);
    if (link.protocol !== "https:" || link.username || link.password || ![authUrl.origin, publicAppOrigin()].includes(link.origin)) throw new AuthWebhookError(400, "Invalid authentication link.");
  }
  return { eventId: event.event_id, email: event.user.email, type, code: event.event_type === "send.otp" ? data.otp_code : undefined, link: event.event_type === "send.magic_link" ? data.link_url : undefined, expiresAt: data.expires_at };
}
