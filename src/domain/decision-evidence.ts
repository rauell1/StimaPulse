import { z } from "zod";
import type { PreviewInputs } from "./schema";
export const tariffEvidenceSchema=z.object({
  sourceUrl:z.url(), reviewedAt:z.iso.date(), reviewedBy:z.string().min(1),
  effectiveFrom:z.iso.date(),effectiveTo:z.iso.date().nullable(),
});
export function assertTariffEvidence(inputs: PreviewInputs, now=new Date()) {
  const evidence=tariffEvidenceSchema.parse(inputs.tariff.evidence);
  const today=now.toISOString().slice(0,10);
  const age=now.getTime()-Date.parse(evidence.reviewedAt);
  if(evidence.reviewedAt>today || age>90*86400_000 || evidence.effectiveFrom>today || (evidence.effectiveTo !== null && (evidence.effectiveTo<today || evidence.effectiveTo<evidence.effectiveFrom)))
    throw new Error("Tariff evidence is expired, future-dated or unreviewed. Review the current tariff before running.");
  if(inputs.tariff.currency!==inputs.financial.currency || inputs.tariff.currency!==inputs.site.currency)
    throw new Error("Tariff and financial currencies must match. Convert with reviewed evidence before running.");
  return evidence;
}
export function reviewedInputs(inputs: PreviewInputs, form: FormData, reviewedBy: string): PreviewInputs {
  if(form.get('tariffReviewed')!=='on') throw new Error('Confirm that the tariff rates and dates were reviewed.');
  const evidence=tariffEvidenceSchema.parse({sourceUrl:form.get('tariffSourceUrl'),reviewedAt:form.get('tariffReviewedAt'),reviewedBy,
    effectiveFrom:form.get('tariffEffectiveFrom'),effectiveTo:form.get('tariffEffectiveTo') || null});
  const result={...inputs,tariff:{...inputs.tariff,evidence}};
  assertTariffEvidence(result);
  return result;
}
