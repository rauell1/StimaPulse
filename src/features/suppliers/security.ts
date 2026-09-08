import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

const MAX_QUOTE_JSON_BYTES = 32_768;

export const supplierInviteSchema = z.object({
  rfqId: z.string().uuid(),
  supplierEmail: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
}).strict();

export const supplierQuoteSchema = z.object({
  rfqId: z.string().uuid(),
  token: z.string().min(32).max(256),
  currency: z.enum(["USD", "KES", "ZAR", "EUR"]),
  validUntil: z.iso.date(),
  leadTimeDays: z.coerce.number().int().min(1).max(3_650),
  warrantyYears: z.coerce.number().min(0).max(100),
  quoteData: z.string().min(2).max(MAX_QUOTE_JSON_BYTES).transform((value, context) => {
    try {
      const parsed: unknown = JSON.parse(value);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        context.addIssue({ code: "custom", message: "Quote details must be a JSON object." });
        return z.NEVER;
      }
      return parsed as Record<string, unknown>;
    } catch {
      context.addIssue({ code: "custom", message: "Quote details must be valid JSON." });
      return z.NEVER;
    }
  }),
}).strict();

export function createInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only a SHA-256 digest is persisted; the bearer secret exists only in the emailed URL. */
export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function normalizeSupplierEmail(email: string): string {
  return email.trim().toLowerCase();
}
