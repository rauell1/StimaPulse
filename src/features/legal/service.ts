import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { platformAuditEvents } from "@/db/schema";
import { legalOperatorConfiguration } from "./operator";
import { legalManifest } from "./manifest";
export const LEGAL_ACCEPTANCE_ACTION = "legal.terms.accepted";
export class LegalAcceptanceError extends Error {
  constructor(message: string, readonly status = 428) { super(message); }
}
export const legalAcceptanceSchema = z.object({ manifestHash: z.string().regex(/^[a-f0-9]{64}$/), termsAccepted: z.literal(true), privacyAcknowledged: z.literal(true) }).strict();
export function currentLegalManifest() {
  const { operator } = legalOperatorConfiguration(process.env);
  if (!operator) throw new LegalAcceptanceError("Operator details are not configured. Contact StimaPulse support before registering or requesting a paid plan.", 503);
  return legalManifest(operator);
}
export function validateLegalAcceptance(input: unknown) {
  const parsed = legalAcceptanceSchema.safeParse(input);
  if (!parsed.success) throw new LegalAcceptanceError("Review and explicitly accept the terms and acknowledge the privacy notice.", 400);
  const manifest = currentLegalManifest();
  if (parsed.data.manifestHash !== manifest.hash) throw new LegalAcceptanceError("Documents changed. Reload and review the current versions.", 409);
  return manifest;
}
export async function latestLegalReceipt(userId: string) {
  const rows = await db().select({ id: platformAuditEvents.id, metadata: platformAuditEvents.metadata, createdAt: platformAuditEvents.createdAt })
    .from(platformAuditEvents).where(and(eq(platformAuditEvents.authUserId, userId), eq(platformAuditEvents.action, LEGAL_ACCEPTANCE_ACTION)))
    .orderBy(desc(platformAuditEvents.createdAt)).limit(1);
  return rows[0] ?? null;
}
export function receiptHash(metadata: unknown) {
  const parsed = z.object({ manifestHash: z.string() }).safeParse(metadata);
  return parsed.success ? parsed.data.manifestHash : undefined;
}
export async function requireCurrentLegalAcceptance(userId: string) {
  const manifest = currentLegalManifest();
  let receipt;
  try { receipt = await latestLegalReceipt(userId); }
  catch { throw new LegalAcceptanceError("Legal acceptance could not be checked. Try again later.", 503); }
  if (!receipt || receiptHash(receipt.metadata) !== manifest.hash) throw new LegalAcceptanceError("Review and accept the current terms in Account settings before continuing.");
  return manifest;
}
export async function recordLegalAcceptance(userId: string, emailVerified: boolean, manifest: ReturnType<typeof legalManifest>, channel: "account-settings" | "email-signup" | "private-invitation") {
  const previous = await latestLegalReceipt(userId);
  if (previous && receiptHash(previous.metadata) === manifest.hash) return previous.createdAt;
  const rows = await db().insert(platformAuditEvents).values({ authUserId: userId, action: LEGAL_ACCEPTANCE_ACTION,
    metadata: { manifestHash: manifest.hash, documents: manifest.documents, contentHashes: manifest.contentHashes, sharedContent: manifest.sharedContent, operator: manifest.operator,
      termsAccepted: true, privacyAcknowledged: true, emailVerified, channel } }).returning({ createdAt: platformAuditEvents.createdAt });
  return rows[0].createdAt;
}
/** Identity comes from a successful provider response, never the submitted user ID. */
export async function recordSignupAcceptance(response: Response, manifest: ReturnType<typeof legalManifest>, channel: "email-signup" | "private-invitation") {
  if (!response.ok) return;
  const payload = await response.clone().json();
  const user = z.object({ id: z.string().min(1), emailVerified: z.boolean().optional() }).safeParse(payload.user);
  if (!user.success) throw new LegalAcceptanceError("Account setup could not record acceptance. Sign in and review the terms before continuing.", 503);
  await recordLegalAcceptance(user.data.id, user.data.emailVerified === true, manifest, channel);
}
