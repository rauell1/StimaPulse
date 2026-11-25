import "server-only";
import { z } from "zod";

/**
 * Pasted settings often carry stray spaces or quotes, and the Upstash console
 * shows both the REST URL (https://...) and the Redis connection string
 * (rediss://default:password@host:6379). Only the REST URL works here, so a
 * connection string is turned into the REST URL for the same host.
 */
export function normalizeRedisRestUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim().replace(/^(['"])(.*)\1$/, "$2").trim();
  if (!trimmed) return undefined;
  if (/^rediss?:\/\//i.test(trimmed)) {
    try {
      return `https://${new URL(trimmed).hostname}`;
    } catch {
      return trimmed;
    }
  }
  return trimmed.replace(/\/+$/, "");
}

/** The same check the Upstash client makes before it will start. */
const UPSTASH_REST_URL = /^https?:\/\/[^\s#$./?].\S*$/;

const positiveInteger = z.coerce.number().int().positive().max(1_000_000_000).optional();
const runtimeSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DEPLOYMENT_TOPOLOGY: z.enum(["distributed", "single-node"]).default("distributed"),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  AI_BILLING_MODE: z.enum(["unmetered", "metered", "nvidia-free"]).default("unmetered"),
  AI_DAILY_REQUEST_LIMIT: z.coerce.number().int().positive().max(10000).default(100),
  AI_INPUT_MICROUSD_PER_MILLION_TOKENS: positiveInteger,
  AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS: positiveInteger,
  AI_DAILY_BUDGET_MICROUSD: positiveInteger,
  ADMIN_EMAILS: z.string().optional(),
  ADMIN_ENTERPRISE_USER_IDS: z.string().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  OPERATIONS_MONITOR_TOKEN: z.string().min(16).optional(),
  NVIDIA_DOCUMENT_MODEL: z.string().trim().min(1).default("openai/gpt-oss-20b"),
}).superRefine((value, context) => {
  if (Boolean(value.UPSTASH_REDIS_REST_URL) !== Boolean(value.UPSTASH_REDIS_REST_TOKEN)) {
    context.addIssue({ code: "custom", path: ["UPSTASH_REDIS_REST_URL"], message: "Redis URL and token must be configured together" });
  }
});

export type RuntimeConfig = z.infer<typeof runtimeSchema>;

/** Validate request-time operational settings without caching mutable test state. */
export function runtimeConfig(source: Record<string, string | undefined> = process.env): RuntimeConfig {
  const normalized = Object.fromEntries(Object.entries(source).map(([key, value]) => [
    key,
    typeof value === "string" && value.trim() === "" ? undefined : value,
  ]));
  normalized.UPSTASH_REDIS_REST_URL = normalizeRedisRestUrl(normalized.UPSTASH_REDIS_REST_URL);
  normalized.UPSTASH_REDIS_REST_TOKEN = normalized.UPSTASH_REDIS_REST_TOKEN?.trim().replace(/^(['"])(.*)\1$/, "$2").trim() || undefined;
  // An address the Upstash client would refuse made it throw inside every
  // rate-limit check, so sign-in answered an empty 500. Treat it as missing
  // instead: the rate limiter then reports itself unavailable, and the log
  // says which setting to fix (never its value).
  if (normalized.UPSTASH_REDIS_REST_URL && !UPSTASH_REST_URL.test(normalized.UPSTASH_REDIS_REST_URL)) {
    console.error("UPSTASH_REDIS_REST_URL is not a REST URL (it must start with https://); Redis is disabled until it is fixed");
    normalized.UPSTASH_REDIS_REST_URL = undefined;
    normalized.UPSTASH_REDIS_REST_TOKEN = undefined;
  }
  const result = runtimeSchema.safeParse(normalized);
  if (!result.success) {
    const problems = result.error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid runtime configuration: ${problems}`);
  }
  return result.data;
}

export function configuredAdminEmails(
  source: Record<string, string | undefined> = process.env,
  fallback = "royokola3@gmail.com,info@rauell.systems",
): readonly string[] {
  return (runtimeConfig(source).ADMIN_EMAILS ?? fallback)
    .split(",")
    .map(value => value.trim().toLowerCase())
    .filter(Boolean);
}


/** Privileged entitlements require explicit private configuration; no defaults. */
export function configuredEnterpriseUserIds(source: Record<string, string | undefined> = process.env): readonly string[] {
  const entries = (runtimeConfig(source).ADMIN_ENTERPRISE_USER_IDS ?? "").split(",").map(value => value.trim()).filter(Boolean);
  return entries.length > 0 && entries.every(value => z.uuid().safeParse(value).success) ? entries : [];
}
