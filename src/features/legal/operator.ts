import { z } from "zod";
const schema = z.object({
  type: z.enum(["individual", "company"]), name: z.string().trim().min(1).max(240),
  address: z.string().trim().min(1).max(500), email: z.email(),
  registrationNumber: z.string().trim().max(120).optional(),
}).superRefine((value, ctx) => {
  if (value.type === "company" && !value.registrationNumber?.trim()) ctx.addIssue({ code: "custom", path: ["registrationNumber"], message: "An incorporated company needs its registration number." });
});
export type LegalOperator = z.infer<typeof schema>;
export function legalOperatorConfiguration(environment: Record<string, string | undefined>) {
  const parsed = schema.safeParse({ type: environment.LEGAL_OPERATOR_TYPE, name: environment.LEGAL_OPERATOR_NAME,
    address: environment.LEGAL_OPERATOR_ADDRESS, email: environment.LEGAL_CONTACT_EMAIL, registrationNumber: environment.LEGAL_COMPANY_REGISTRATION_NUMBER });
  return parsed.success ? { operator: parsed.data, missing: [] as string[] } : { operator: null, missing: [...new Set(parsed.error.issues.map(i => String(i.path[0])))] };
}
