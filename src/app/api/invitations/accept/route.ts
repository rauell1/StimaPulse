import { validateLegalAcceptance, recordSignupAcceptance, LegalAcceptanceError } from "@/features/legal/service";
import { auth } from "@/lib/auth";
import { consumeInvitation } from "@/features/access-invitations/service";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";
import { signUpSchema } from "@/features/authentication/schemas/credentials";
import { signUpRateLimiter, getClientIp, rateLimitKey, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
import { after } from "next/server";
import { configuredAdminEmails } from "@/lib/config/runtime";
import { sendEmail } from "@/lib/email/client";
import { renderAdminUserAlert } from "@/lib/email/templates";
import { logger } from "@/lib/observability/logger";

export const runtime = "nodejs";
const handler = auth.handler();
const failure = (message: string, status: number) => Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  if (request.headers.get("origin") !== origin) return failure("Open your invitation on StimaPulse to continue.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return failure("Invalid request.", 400);
  const decision = await signUpRateLimiter.check(rateLimitKey("invite-signup", getClientIp(request.headers)));
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) return tooManyRequestsResponse(decision);
  let raw: string;
  try { raw = await readBoundedText(request, 4096); }
  catch (error) { return failure("Invalid request.", error instanceof RequestBodyError ? error.status : 400); }
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return failure("Check your details and try again.", 400); }
  const parsed = signUpSchema.safeParse(payload);
  if (!parsed.success || typeof payload.token !== "string") return failure("Check your name, email and password.", 400);
  let manifest;
  try { manifest = validateLegalAcceptance(payload.legalAcceptance); }
  catch (error) { return failure(error instanceof LegalAcceptanceError ? error.message : "Legal documents could not be checked.", error instanceof LegalAcceptanceError ? error.status : 503); }
  try {
    if (!await consumeInvitation(payload.token, parsed.data.email)) return failure("This invitation is invalid, expired or already used. Ask for a new invitation.", 403);
    // The regular Auth route stays closed. Only this email-bound, consumed
    // invitation can reach the provider's email signup handler.
    const forwarded = new Request(`${origin}/api/auth/sign-up/email`, {
      method: "POST", headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ ...parsed.data, callbackURL: `${origin}/workspace` }),
    });
    const response = await handler.POST(forwarded, { params: { path: ["sign-up", "email"] } } as never);
    if (!response.ok) return failure("Account setup did not finish. If you already have an account, sign in. Otherwise ask for a new invitation.", 400);
    await recordSignupAcceptance(response, manifest, "private-invitation");
    response.headers.set("Cache-Control", "no-store");

    const userName = parsed.data.name;
    const userEmail = parsed.data.email;
    try {
      after(async () => {
        try {
          const admins = configuredAdminEmails();
          const alert = renderAdminUserAlert({
            kind: "account-created",
            userName,
            userEmail,
            baseUrl: origin,
          });
          for (const admin of admins) {
            await sendEmail({
              to: admin,
              ...alert,
              idempotencyKey: `admin-new-account/${userEmail}`,
            });
          }
        } catch (err) {
          logger.error("Failed to notify admin of new account", { error: err instanceof Error ? err.message : String(err) });
        }
      });
    } catch {
      // If called outside request scope (e.g. in certain test runners), do not block signup
    }

    return response;
  } catch {
    return failure("Account setup could not finish. If the account was created, sign in and review the terms; otherwise ask for a new invitation.", 503);
  }
}
