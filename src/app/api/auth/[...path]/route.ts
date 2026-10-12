import { validateLegalAcceptance, recordSignupAcceptance, LegalAcceptanceError } from "@/features/legal/service";
import { readBoundedText, RequestBodyError } from "@/lib/security/request-body";
import { signUpSchema } from "@/features/authentication/schemas/credentials";
import { auth } from "@/lib/auth";
import { serverEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";
import {
  authRateLimiter,
  getClientIp,
  rateLimitKey,
  rateLimitUnavailableResponse,
  signUpRateLimiter,
  tooManyRequestsResponse,
} from "@/lib/security/rate-limit";

const handler = auth.handler();

async function getProviderErrorCode(response: Response): Promise<string | undefined> {
  if (response.ok) return undefined;
  try {
    const payload = (await response.clone().json()) as Record<string, unknown>;
    const nested =
      payload.error && typeof payload.error === "object"
        ? (payload.error as Record<string, unknown>)
        : undefined;
    const code = typeof payload.code === "string" ? payload.code : nested?.code;
    return typeof code === "string" && /^[A-Z0-9_-]{2,80}$/i.test(code)
      ? code
      : undefined;
  } catch {
    return undefined;
  }
}

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const ip = getClientIp(request.headers);
  const url = new URL(request.url);
  const decision = await authRateLimiter.check(rateLimitKey("auth-get", ip));
  if (decision.available === false) return rateLimitUnavailableResponse();
  if (!decision.allowed) {
    return tooManyRequestsResponse(decision);
  }
  const params = await context.params;
  const response = await handler.GET(request, { params } as never);
  const setCookies = response.headers.getSetCookie();
  const cookieNames = setCookies.map((c) => c.split("=")[0].trim());
  logger.info("auth-route-get", {
    path: url.pathname,
    status: response.status,
    hasSetCookie: setCookies.length > 0,
    cookieNames,
  });
  return response;
}

export async function POST(request: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const ip = getClientIp(request.headers);
  const url = new URL(request.url);
  const path = url.pathname.toLowerCase();
  const registrationsEnabled = serverEnv().PUBLIC_REGISTRATIONS_ENABLED;
  const isSignUp = path.includes("sign-up") || path.includes("signup");
  const isSocialSignIn = path.includes("sign-in/social");

  // Social auth can provision a new account as part of sign-in, so it must be
  // paused alongside explicit sign-up to make the rollout gate effective.
  if (!registrationsEnabled && (isSignUp || isSocialSignIn)) {
    return Response.json(
      {
        error: {
          message:
            "New accounts are paused while StimaPulse prepares for launch. Join the waitlist for access updates.",
        },
      },
      { status: 403 },
    );
  }

  if (isSignUp) {
    const decision = await signUpRateLimiter.check(rateLimitKey("sign-up", ip));
    if (decision.available === false) return rateLimitUnavailableResponse();
    if (!decision.allowed) {
      return tooManyRequestsResponse(
        decision,
        "Too many sign-up attempts. Please try again later.",
      );
    }
  } else {
    const decision = await authRateLimiter.check(rateLimitKey("auth-post", ip));
    if (decision.available === false) return rateLimitUnavailableResponse();
    if (!decision.allowed) {
      return tooManyRequestsResponse(decision);
    }
  }

  let signupManifest;
  if (isSignUp) {
    if (request.headers.get("origin") !== url.origin) return Response.json({ error: { message: "Origin rejected" } }, { status: 403 });
    if (!path.endsWith("/sign-up/email")) return Response.json({ error: { message: "Use email registration." } }, { status: 400 });
    try {
      const payload = JSON.parse(await readBoundedText(request, 4096));
      const credentials = signUpSchema.safeParse(payload);
      if (!credentials.success) return Response.json({ error: { message: "Check your name, email and password." } }, { status: 400 });
      signupManifest = validateLegalAcceptance(payload.legalAcceptance);
      request = new Request(request.url, { method: "POST", headers: { "Content-Type": "application/json", Origin: url.origin },
        body: JSON.stringify({ ...credentials.data, callbackURL: `${url.origin}/workspace` }) });
    } catch (error) {
      return Response.json({ error: { message: error instanceof LegalAcceptanceError ? error.message : "Registration could not verify acceptance." } },
        { status: error instanceof LegalAcceptanceError || error instanceof RequestBodyError ? error.status : 400 });
    }
  }
  const params = await context.params;
  const response = await handler.POST(request, { params } as never);
  if (signupManifest && response.ok) {
    try { await recordSignupAcceptance(response, signupManifest, "email-signup"); }
    catch { return Response.json({ error: { message: "Account setup could not record acceptance. Sign in and review the terms before continuing." } }, { status: 503 }); }
  }
  const providerErrorCode = await getProviderErrorCode(response);
  const setCookies = response.headers.getSetCookie();
  const cookieNames = setCookies.map((c) => c.split("=")[0].trim());
  logger.info("auth-route-post", {
    path: url.pathname,
    status: response.status,
    hasSetCookie: setCookies.length > 0,
    cookieNames,
    providerErrorCode,
  });
  return response;
}

