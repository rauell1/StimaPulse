import "server-only";
import { createHash } from "node:crypto";
import { SERVER_ENGINE_NAME, ENGINE_VERSION } from "@/domain/engine";
import { SCHEMA_VERSION, type PreviewInputs } from "@/domain/schema";
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]));
  return value;
}
/** Tariff review is recorded on the run; it does not create duplicate assumption versions. */
export function assumptionFingerprint(inputs: PreviewInputs): string {
  const tariff = { ...inputs.tariff }; delete tariff.evidence;
  return createHash("sha256").update(JSON.stringify(canonical({ ...inputs, tariff }))).digest("hex");
}
export function runIdempotencyKey(scenarioId: string, assumptionSetId: string, evidence: string): string {
  return createHash("sha256").update([scenarioId, assumptionSetId, SERVER_ENGINE_NAME, ENGINE_VERSION, SCHEMA_VERSION, evidence].join("|")).digest("hex");
}
export function evidenceIdentity(form: FormData): string {
  const description = String(form.get("tariffSourceDescription") ?? "").trim();
  // The description is appended only when present so existing link-based keys stay stable.
  return JSON.stringify([form.get("tariffSourceUrl"), form.get("tariffReviewedAt"), form.get("tariffEffectiveFrom"), form.get("tariffEffectiveTo") || "", ...(description ? [description] : [])]);
}
