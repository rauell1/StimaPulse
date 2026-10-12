import { z } from "zod";
import { APPROVED_INDIVIDUAL_OPERATOR } from "./approved-operator";
const completedText = (maximum: number) => z.string().trim().min(1).max(maximum).refine(value => !/^\[.*\]$|^(TBD|TODO|PLACEHOLDER|CHANGEME)$/i.test(value), "Replace draft placeholders with actual operator details.");
const schema = z.object({
  type: z.enum(["individual", "company"]), name: completedText(240),
  address: completedText(500), email: z.email(),
  registrationNumber: z.union([z.literal(""), completedText(120)]).optional(),
}).superRefine((value, ctx) => {
  if (value.type === "company" && !value.registrationNumber?.trim()) ctx.addIssue({ code: "custom", path: ["registrationNumber"], message: "An incorporated company needs its registration number." });
});
export type LegalOperator = z.infer<typeof schema>;
export function legalOperatorConfiguration(environment: Record<string, string | undefined>) {
  const keys = ["LEGAL_OPERATOR_TYPE", "LEGAL_OPERATOR_NAME", "LEGAL_OPERATOR_ADDRESS", "LEGAL_CONTACT_EMAIL", "LEGAL_COMPANY_REGISTRATION_NUMBER"];
  // An incomplete override must never inherit a founder name or invent incorporation.
  if (keys.every(key => environment[key] === undefined)) return { operator: { ...APPROVED_INDIVIDUAL_OPERATOR } as LegalOperator, missing: [] as string[] };
  const parsed = schema.safeParse({ type: environment.LEGAL_OPERATOR_TYPE, name: environment.LEGAL_OPERATOR_NAME,
    address: environment.LEGAL_OPERATOR_ADDRESS, email: environment.LEGAL_CONTACT_EMAIL, registrationNumber: environment.LEGAL_COMPANY_REGISTRATION_NUMBER });
  return parsed.success ? { operator: parsed.data, missing: [] as string[] } : { operator: null, missing: [...new Set(parsed.error.issues.map(i => String(i.path[0])))] };
}
