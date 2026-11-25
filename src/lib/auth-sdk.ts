import { NextResponse } from "next/server";
import { createNeonAuth } from "@neondatabase/auth/next/server";
import { serverEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";

const env = serverEnv();

type NeonAuthInstance = ReturnType<typeof createNeonAuth>;

function createLocalSingleUserAuth(): NeonAuthInstance {
  const localUser = {
    id: env.LOCAL_USER_ID,
    email: env.LOCAL_USER_EMAIL,
    name: env.LOCAL_USER_NAME,
    emailVerified: true,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  const localSession = {
    id: "local-single-user-session",
    userId: env.LOCAL_USER_ID,
    expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    token: "local-single-user-token",
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };

  const stub = {
    getSession: async () => ({
      data: { user: localUser, session: localSession },
      error: null,
    }),
    middleware: () => async () => NextResponse.next(),
    handler: () => ({
      GET: async () => NextResponse.json({ user: localUser, session: localSession }),
      POST: async () => NextResponse.json({ user: localUser, session: localSession }),
      PUT: async () => NextResponse.json({ ok: true }),
      DELETE: async () => NextResponse.json({ ok: true }),
      PATCH: async () => NextResponse.json({ ok: true }),
    }),
  };

  return stub as unknown as NeonAuthInstance;
}

/**
 * Authentication SDK adapter.
 *
 * - In AUTH_MODE=neon (default), uses Neon Auth with HttpOnly cookies.
 * - In AUTH_MODE=local-single-user, returns a seeded local engineer session
 *   with zero external cloud auth dependencies.
 */
export const authSdk: NeonAuthInstance =
  env.AUTH_MODE === "local-single-user"
    ? createLocalSingleUserAuth()
    : createNeonAuth({
        baseUrl: env.NEON_AUTH_BASE_URL!,
        cookies: { secret: env.NEON_AUTH_COOKIE_SECRET!, sameSite: "lax" },
        logger: {
          error: (message, meta) => logger.error(`neon-auth: ${message}`, meta),
          warn: (message, meta) => logger.warn(`neon-auth: ${message}`, meta),
          info: (message, meta) => logger.info(`neon-auth: ${message}`, meta),
          debug: (message, meta) => logger.debug(`neon-auth: ${message}`, meta),
        },
      });
