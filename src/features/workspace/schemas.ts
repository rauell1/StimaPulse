import { z } from "zod";

/**
 * Input validation for workspace mutations. Server actions parse with these
 * before any database work; the same schemas back the form UIs.
 */

export const SUPPORTED_MARKETS = [
  { countryCode: "KE", label: "Kenya", timezone: "Africa/Nairobi" },
  { countryCode: "NG", label: "Nigeria", timezone: "Africa/Lagos" },
  { countryCode: "ZA", label: "South Africa", timezone: "Africa/Johannesburg" },
  { countryCode: "GH", label: "Ghana", timezone: "Africa/Accra" },
  { countryCode: "RW", label: "Rwanda", timezone: "Africa/Kigali" },
  { countryCode: "UG", label: "Uganda", timezone: "Africa/Kampala" },
  { countryCode: "TZ", label: "Tanzania", timezone: "Africa/Dar_es_Salaam" },
  { countryCode: "EG", label: "Egypt", timezone: "Africa/Cairo" },
] as const;

const SUPPORTED_COUNTRY_CODES = SUPPORTED_MARKETS.map((m) => m.countryCode);
const SUPPORTED_TIMEZONES = SUPPORTED_MARKETS.map((m) => m.timezone);

export const organizationInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter an organization name.")
    .max(200, "Organization name is too long."),
});

export const siteInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter a site name.")
    .max(200, "Site name is too long."),
  countryCode: z.enum(
    SUPPORTED_COUNTRY_CODES as [string, ...string[]],
    { message: "Choose a supported market." },
  ),
  timezone: z.enum(SUPPORTED_TIMEZONES as [string, ...string[]], {
    message: "Choose a time zone.",
  }),
});

export type OrganizationInput = z.infer<typeof organizationInputSchema>;
export type SiteInput = z.infer<typeof siteInputSchema>;

/** Shared result shape for form-backed server actions (useActionState). */
export interface ActionState {
  error?: string;
}

export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}
