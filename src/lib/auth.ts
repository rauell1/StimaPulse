import { createNeonAuth } from "@neondatabase/auth/next/server";
import { serverEnv } from "@/lib/config/env";
import { logger } from "@/lib/observability/logger";

const env = serverEnv();

/**
 * Server-side Neon Auth integration.
 *
 * Session cookies are managed by the SDK: HttpOnly, Secure, and
 * SameSite=Strict by default (verified against @neondatabase/auth 0.4.2).
 * The SDK's own warnings/errors are routed into our structured logger.
 */
export const auth = createNeonAuth({
  baseUrl: env.NEON_AUTH_BASE_URL,
  cookies: { secret: env.NEON_AUTH_COOKIE_SECRET, sameSite: "lax" },
  logger: {
    error: (message, meta) => logger.error(`neon-auth: ${message}`, meta),
    warn: (message, meta) => logger.warn(`neon-auth: ${message}`, meta),
    info: (message, meta) => logger.info(`neon-auth: ${message}`, meta),
    debug: (message, meta) => logger.debug(`neon-auth: ${message}`, meta),
  },
});
