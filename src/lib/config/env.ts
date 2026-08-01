import { z } from "zod";

/**
 * Server-only environment configuration.
 *
 * Every server environment variable the application reads is declared here so
 * that a misconfigured deployment fails at startup with a named error instead
 * of failing at request time. Never import this module from client components.
 */

const serverEnvSchema = z.object({
  // Neon Auth server endpoint, e.g. https://ep-xxxx.neonauth.<region>.aws.neon.tech
  NEON_AUTH_BASE_URL: z
    .string()
    .url("NEON_AUTH_BASE_URL must be a valid URL")
    .refine((value) => value.startsWith("https://"), {
      message: "NEON_AUTH_BASE_URL must use https",
    }),
  // Signs the session-data cache cookie. Neon Auth requires >= 32 characters.
  NEON_AUTH_COOKIE_SECRET: z
    .string()
    .min(32, "NEON_AUTH_COOKIE_SECRET must be at least 32 characters"),
  // Pooled Postgres connection for application queries. Migrations use
  // DATABASE_URL_UNPOOLED via drizzle-kit and are validated there, not here.
  DATABASE_URL: z
    .string()
    .url("DATABASE_URL must be a valid connection URL")
    .refine((value) => value.startsWith("postgres"), {
      message: "DATABASE_URL must be a postgres:// or postgresql:// URL",
    }),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  // Closed by default while SafariCharge is in private rollout. This controls
  // both the public auth UI and the server-side auth gateway.
  PUBLIC_REGISTRATIONS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  // Resend API key for outbound application email. Optional: when absent the
  // email layer no-ops in non-production and throws in production, so local
  // development and tests never require it.
  RESEND_API_KEY: z.string().min(1).optional(),
  // Verified sender, e.g. "SafariCharge <hello@safaricharge.example>". Required
  // only when RESEND_API_KEY is set; validated at send time, not startup.
  EMAIL_FROM: z.string().min(3).optional(),
  // Absolute origin used to build links inside emails (confirm, unsubscribe,
  // account deletion). Falls back to the request origin when unset.
  APP_BASE_URL: z
    .string()
    .url("APP_BASE_URL must be a valid URL")
    .optional(),
  // Signs stateless email tokens (HMAC). Falls back to NEON_AUTH_COOKIE_SECRET
  // when unset so deployments need not manage a second secret.
  EMAIL_TOKEN_SECRET: z
    .string()
    .min(32, "EMAIL_TOKEN_SECRET must be at least 32 characters")
    .optional(),
  // Optional local AI Gateway credential. Vercel deployments normally use
  // the platform-injected OIDC token instead.
  AI_GATEWAY_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().regex(/^openai\//).default("openai/gpt-5.6-terra"),
  // Comma-separated NVIDIA API keys (build.nvidia.com). When present, AI runs on
  // NVIDIA with key rotation and model fallback; when absent, it falls back to
  // the gateway AI_MODEL above. Optional so the app never fails to boot on it.
  NVIDIA_API_KEY: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates raw environment values. Exported separately from the cached
 * accessor so validation logic is testable without mutating process.env.
 */
export function parseServerEnv(
  source: Record<string, string | undefined>,
): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    // Names and rules only - never echo the received values.
    throw new Error(`Invalid server environment: ${problems}`);
  }
  return result.data;
}

let cached: ServerEnv | undefined;

/** Returns the validated server environment, parsing it once per process. */
export function serverEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
