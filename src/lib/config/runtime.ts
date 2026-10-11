import "server-only";
import { z } from "zod";

const positiveInteger = z.coerce.number().int().positive().max(1_000_000_000).optional();
const runtimeSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  AI_BILLING_MODE: z.enum(["metered", "nvidia-free"]).default("metered"),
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
