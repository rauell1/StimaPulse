import { z } from "zod";

/**
 * Input validation for workspace mutations. Server actions parse with these
 * before any database work; the same schemas back the form UIs.
 */

/**
 * `minorUnitExponent` follows ISO 4217 (RWF and UGX have no minor unit).
 * Money entered in major units is converted with 10^exponent.
 */
export const SUPPORTED_MARKETS = [
  { countryCode: "KE", label: "Kenya", timezone: "Africa/Nairobi", currency: "KES", minorUnitExponent: 2 },
  { countryCode: "NG", label: "Nigeria", timezone: "Africa/Lagos", currency: "NGN", minorUnitExponent: 2 },
  { countryCode: "ZA", label: "South Africa", timezone: "Africa/Johannesburg", currency: "ZAR", minorUnitExponent: 2 },
  { countryCode: "GH", label: "Ghana", timezone: "Africa/Accra", currency: "GHS", minorUnitExponent: 2 },
  { countryCode: "RW", label: "Rwanda", timezone: "Africa/Kigali", currency: "RWF", minorUnitExponent: 0 },
  { countryCode: "UG", label: "Uganda", timezone: "Africa/Kampala", currency: "UGX", minorUnitExponent: 0 },
  { countryCode: "TZ", label: "Tanzania", timezone: "Africa/Dar_es_Salaam", currency: "TZS", minorUnitExponent: 2 },
  { countryCode: "EG", label: "Egypt", timezone: "Africa/Cairo", currency: "EGP", minorUnitExponent: 2 },
  { countryCode: "DE", label: "Germany", timezone: "Europe/Berlin", currency: "EUR", minorUnitExponent: 2 },
  { countryCode: "GB", label: "United Kingdom", timezone: "Europe/London", currency: "GBP", minorUnitExponent: 2 },
  { countryCode: "ES", label: "Spain", timezone: "Europe/Madrid", currency: "EUR", minorUnitExponent: 2 },
  { countryCode: "JP", label: "Japan", timezone: "Asia/Tokyo", currency: "JPY", minorUnitExponent: 0 },
] as const;

export type SupportedMarket = (typeof SUPPORTED_MARKETS)[number];

const SUPPORTED_COUNTRY_CODES = SUPPORTED_MARKETS.map((m) => m.countryCode);
const SUPPORTED_TIMEZONES = SUPPORTED_MARKETS.map((m) => m.timezone);

export const organizationInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter an organization name.")
    .max(200, "Organization name is too long."),
});

const siteSystemsSchema = z.object({
  gridEnabled: z.boolean(),
  solarEnabled: z.boolean(),
  evChargingEnabled: z.boolean(),
  waterPumpingEnabled: z.boolean(),
}).refine(
  (systems) => Object.values(systems).some(Boolean),
  { message: "Choose at least one site system." },
);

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
}).and(siteSystemsSchema);

export const siteSystemsInputSchema = z.object({
  siteId: z.string().uuid(),
}).and(siteSystemsSchema);

export type OrganizationInput = z.infer<typeof organizationInputSchema>;
export type SiteInput = z.infer<typeof siteInputSchema>;

/** Shared result shape for form-backed server actions (useActionState). */
export interface ActionState {
  error?: string;
}

export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}
