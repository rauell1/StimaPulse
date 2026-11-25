import { z } from "zod";

/**
 * Server-only environment configuration.
 *
 * Every server environment variable the application reads is declared here so
 * that a misconfigured deployment fails at startup with a named error instead
 * of failing at request time. Never import this module from client components.
 */

const serverEnvSchema = z.object({
  // Deployment topology: "single-node" permits laptop/VPS production runs
  // without Upstash Redis or Resend; "distributed" enforces cloud safeguards.
  DEPLOYMENT_TOPOLOGY: z
    .enum(["distributed", "single-node"])
    .default("distributed"),
  // Authentication mode: "neon" uses Neon Auth; "local-single-user" auto-signs
  // in a seeded local engineer account for zero-SaaS laptop usage.
  AUTH_MODE: z.enum(["neon", "local-single-user"]).default("neon"),
  LOCAL_USER_ID: z
    .string()
    .uuid()
    .default("00000000-0000-4000-8000-000000000001"),
  LOCAL_USER_EMAIL: z
    .string()
    .email()
    .default("engineer@localhost.stimapulse.local"),
  LOCAL_USER_NAME: z.string().min(1).default("Local Engineer"),
  // Database driver: "auto" selects neon-http for Neon hosts and postgres for
  // local/standard PostgreSQL URLs.
  DATABASE_DRIVER: z.enum(["auto", "neon-http", "postgres"]).default("auto"),
  // Local filesystem upload directory for zero-cloud laptop mode.
  LOCAL_STORAGE_DIR: z.string().min(1).optional(),
  // Neon Auth server endpoint, e.g. https://ep-xxxx.neonauth.<region>.aws.neon.tech
  NEON_AUTH_BASE_URL: z
    .string()
    .url("NEON_AUTH_BASE_URL must be a valid URL")
    .refine((value) => value.startsWith("https://"), {
      message: "NEON_AUTH_BASE_URL must use https",
    })
    .optional(),
  // Signs the session-data cache cookie. Neon Auth requires >= 32 characters.
  NEON_AUTH_COOKIE_SECRET: z
    .string()
    .min(32, "NEON_AUTH_COOKIE_SECRET must be at least 32 characters")
    .optional(),
  // Pooled Postgres connection for application queries. Migrations use
  // DATABASE_URL_UNPOOLED (falling back to DATABASE_URL) via drizzle-kit.
  DATABASE_URL: z
    .string()
    .url("DATABASE_URL must be a valid connection URL")
    .refine((value) => value.startsWith("postgres"), {
      message: "DATABASE_URL must be a postgres:// or postgresql:// URL",
    }),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  // Vercel-injected deployment context. "production" = the main production
  // deployment; "preview" = a branch/PR preview; "development" = local
  // `vercel dev`. Absent when running outside Vercel (local npm dev, CI).
  // Used to treat preview deployments like development for email (no throw).
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  // Open by default for open-source StimaPulse. Operators can set "false"
  // for private or invite-only deployments.
  PUBLIC_REGISTRATIONS_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  // Resend API key for outbound application email. Optional: when absent the
  // email layer no-ops in non-production and throws in production, so local
  // development and tests never require it.
  RESEND_API_KEY: z.string().min(1).optional(),
  // Verified sender, e.g. "StimaPulse <hello@StimaPulse.example>". Required
  // only when RESEND_API_KEY is set; validated at send time, not startup.
  EMAIL_FROM: z.string().min(3).optional(),
  // Absolute origin used to build links inside emails (confirm, unsubscribe,
  // account deletion). Falls back to the request origin when unset.
  APP_BASE_URL: z
    .string()
    .url("APP_BASE_URL must be a valid URL")
    .optional(),
  // Background jobs run inline for local development/tests and through signed
  // QStash delivery in production. Production deployments should set qstash.
  BACKGROUND_JOBS_MODE: z.enum(["inline", "qstash"]).default("inline"),
  QSTASH_URL: z.string().url().optional(),
  QSTASH_TOKEN: z.string().min(1).optional(),
  QSTASH_CURRENT_SIGNING_KEY: z.string().min(1).optional(),
  QSTASH_NEXT_SIGNING_KEY: z.string().min(1).optional(),
  REPORT_ARTIFACTS_MODE: z.enum(["dynamic", "blob"]).default("dynamic"),
  MALWARE_SCAN_WORKER_TOKEN: z.string().min(64).optional(),
  BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
  // S3-compatible object storage (src/lib/storage/object-storage.ts). Declared
  // here so the report rule below can see whether it is configured.
  AWS_ENDPOINT_URL_S3: z.string().url().optional(),
  AWS_ACCESS_KEY_ID: z.string().min(1).optional(),
  AWS_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  OBJECT_STORAGE_BUCKET: z.string().min(1).optional(),
  // Proposal videos (docs/PROPOSAL_VIDEOS_MVP.md) render on HyperFrames Cloud
  // and are stored privately in Blob. Off unless explicitly enabled.
  PROPOSAL_VIDEOS_MODE: z.enum(["off", "hyperframes-cloud"]).default("off"),
  HEYGEN_API_KEY: z.string().min(1).optional(),
  HEYGEN_API_URL: z.string().url().default("https://api.heygen.com"),
  // Shared Redis credentials. Required in production - rate limiting uses a
  // sliding-window counter in Redis to enforce limits across all serverless
  // instances. In development/test the pair is optional and the rate limiter
  // falls back to per-process memory (no cross-instance protection).
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  // Signs stateless email tokens (HMAC). Falls back to NEON_AUTH_COOKIE_SECRET
  // when unset so deployments need not manage a second secret.
  EMAIL_TOKEN_SECRET: z
    .string()
    .min(32, "EMAIL_TOKEN_SECRET must be at least 32 characters")
    .optional(),
  // Optional local AI Gateway credential. Vercel deployments normally use
  // the platform-injected OIDC token instead.
  AI_GATEWAY_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().regex(/^openai\//).default("openai/gpt-4o"),
  // NVIDIA API keys (build.nvidia.com); the first parsed key is used.
  // No automatic rotation, model fallback or paid gateway fallback is enabled.
  // Optional so the app can boot without AI configured.
  NVIDIA_CHAT_MODEL: z.string().trim().min(1).default("meta/llama-3.2-11b-vision-instruct"),
  NVIDIA_HEAVY_MODEL: z.string().trim().min(1).default("meta/llama-3.2-90b-vision-instruct"),
  NVIDIA_API_KEY: z.string().min(1).optional(),
  // Optional separate NVIDIA API key dedicated to the heavier per-run analysis
  // model (see src/lib/ai/nvidia.ts resolveHeavyModel), kept apart from
  // NVIDIA_API_KEY so the light chat model's key/quota stays isolated. Falls
  // back to NVIDIA_API_KEY when unset.
  NVIDIA_HEAVY_API_KEY: z.string().min(1).optional(),
  // Independent document extraction configuration; never borrows other AI keys.
  NVIDIA_DOCUMENT_API_KEY: z.string().trim().min(1).optional(),
  NVIDIA_DOCUMENT_MODEL: z.string().trim().min(1).default("openai/gpt-oss-20b"),
  NVIDIA_DOCUMENT_BASE_URL: z.string().trim().url().default("https://integrate.api.nvidia.com/v1"),
  // Google Maps Platform Solar API key. Optional and key-gated: when absent the
  // solar lookup uses NASA POWER only and the provider selector is hidden.
  GOOGLE_SOLAR_API_KEY: z.string().min(1).optional(),
  // Set true when this deployment's Google billing account is EEA-based. Under
  // Google's EEA terms (8 July 2025) some Solar API content is not returned;
  // the UI surfaces a notice and results can fall back to NASA POWER.
  GOOGLE_SOLAR_EEA_RESTRICTED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  FORECAST_SERVICE_URL: z.string().url().optional(),
  OPTIMIZATION_SERVICE_URL: z.string().url().optional(),
  SCIENTIFIC_VALIDATION_SERVICE_URL: z.string().url().optional(),
  SOLAR_SCIENCE_SERVICE_URL: z.string().url().optional(),
  DECISION_SERVICE_TOKEN: z.string().min(16).optional(),
  CRON_SECRET: z.string().min(16).optional(),
}).superRefine((value, context) => {
  if (value.AUTH_MODE === "neon") {
    if (!value.NEON_AUTH_BASE_URL) {
      context.addIssue({
        code: "custom",
        path: ["NEON_AUTH_BASE_URL"],
        message: "NEON_AUTH_BASE_URL is required when AUTH_MODE=neon",
      });
    }
    if (!value.NEON_AUTH_COOKIE_SECRET) {
      context.addIssue({
        code: "custom",
        path: ["NEON_AUTH_COOKIE_SECRET"],
        message: "NEON_AUTH_COOKIE_SECRET is required when AUTH_MODE=neon",
      });
    }
  }
  const redisConfigured = Boolean(
    value.UPSTASH_REDIS_REST_URL && value.UPSTASH_REDIS_REST_TOKEN,
  );
  const redisPartiallyConfigured = Boolean(
    value.UPSTASH_REDIS_REST_URL || value.UPSTASH_REDIS_REST_TOKEN,
  );
  if (redisPartiallyConfigured && !redisConfigured) {
    context.addIssue({
      code: "custom",
      path: ["UPSTASH_REDIS_REST_URL"],
      message: "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set together",
    });
  }
  if (
    value.NODE_ENV === "production" &&
    value.DEPLOYMENT_TOPOLOGY !== "single-node" &&
    !redisConfigured
  ) {
    for (const name of [
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
    ] as const) {
      if (!value[name]) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: `${name} is required in production (rate limiting requires a shared Redis store across serverless instances)`,
        });
      }
    }
  }

  if (value.BACKGROUND_JOBS_MODE === "qstash") {
    for (const name of [
      "APP_BASE_URL",
      "QSTASH_TOKEN",
      "QSTASH_CURRENT_SIGNING_KEY",
      "QSTASH_NEXT_SIGNING_KEY",
    ] as const) {
      if (!value[name]) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: `${name} is required when BACKGROUND_JOBS_MODE=qstash`,
        });
      }
    }
  }
  if (value.REPORT_ARTIFACTS_MODE === "blob") {
    if (value.BACKGROUND_JOBS_MODE !== "qstash") {
      context.addIssue({
        code: "custom",
        path: ["REPORT_ARTIFACTS_MODE"],
        message: "REPORT_ARTIFACTS_MODE=blob requires BACKGROUND_JOBS_MODE=qstash",
      });
    }
    // Reports are stored in R2 or object storage when configured
    // (src/lib/storage/blob-compat.ts); Vercel Blob is only needed without them.
    // The same four values objectStorageConfigured() needs.
    const objectStorageConfigured = Boolean(
      value.AWS_ENDPOINT_URL_S3 && value.AWS_ACCESS_KEY_ID && value.AWS_SECRET_ACCESS_KEY && value.OBJECT_STORAGE_BUCKET,
    );
    if (!value.BLOB_READ_WRITE_TOKEN && !objectStorageConfigured) {
      context.addIssue({
        code: "custom",
        path: ["BLOB_READ_WRITE_TOKEN"],
        message: "BLOB_READ_WRITE_TOKEN or object storage (AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and OBJECT_STORAGE_BUCKET) is required when REPORT_ARTIFACTS_MODE=blob",
      });
    }
  }
  if (value.PROPOSAL_VIDEOS_MODE === "hyperframes-cloud") {
    for (const name of ["APP_BASE_URL", "HEYGEN_API_KEY", "BLOB_READ_WRITE_TOKEN"] as const) {
      if (!value[name]) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: `${name} is required when PROPOSAL_VIDEOS_MODE=hyperframes-cloud`,
        });
      }
    }
  }
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates raw environment values. Exported separately from the cached
 * accessor so validation logic is testable without mutating process.env.
 */
export function parseServerEnv(
  source: Record<string, string | undefined>,
): ServerEnv {
  // `.env.example` intentionally shows optional keys with blank values. Treat
  // those blanks as absent so optional fields and schema defaults behave the
  // same in local files, CI, and platform-managed environments. Required
  // values still fail validation after normalization.
  const normalized = Object.fromEntries(
    Object.entries(source).map(([key, value]) => [
      key,
      typeof value === "string" && value.trim() === "" ? undefined : value,
    ]),
  );
  const result = serverEnvSchema.safeParse(normalized);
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
