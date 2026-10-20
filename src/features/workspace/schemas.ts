import { z } from "zod";

/**
 * Input validation for workspace mutations. Server actions parse with these
 * before any database work; the same schemas back the form UIs.
 */

/**
 * `minorUnitExponent` follows ISO 4217 (RWF and UGX have no minor unit).
 * Money entered in major units is converted with 10^exponent.
 *
 * `tariffIsPartial` - true while the regional preset's tariff figures have not
 * been reviewed against a primary source. The UI surfaces a notice when this
 * is true and no org-level approved tariff record exists, so users know to
 * enter the rate from their utility bill rather than expecting a verified
 * default. Flip to false once the corresponding regional preset row carries a
 * real reviewed source (see docs/MIGRATION_PLAN.md risk R4).
 */
export type MarketTier = "verified" | "beta" | "unlocked";

export const SUPPORTED_MARKETS = [
  { countryCode: "DZ", label: "Algeria", timezone: "Africa/Algiers", currency: "DZD", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "AO", label: "Angola", timezone: "Africa/Luanda", currency: "AOA", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "BJ", label: "Benin", timezone: "Africa/Porto-Novo", currency: "XOF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "BW", label: "Botswana", timezone: "Africa/Gaborone", currency: "BWP", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "BF", label: "Burkina Faso", timezone: "Africa/Ouagadougou", currency: "XOF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "BI", label: "Burundi", timezone: "Africa/Bujumbura", currency: "BIF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "CV", label: "Cabo Verde", timezone: "Atlantic/Cape_Verde", currency: "CVE", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "CM", label: "Cameroon", timezone: "Africa/Douala", currency: "XAF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "CF", label: "Central African Republic", timezone: "Africa/Bangui", currency: "XAF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "TD", label: "Chad", timezone: "Africa/Ndjamena", currency: "XAF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "KM", label: "Comoros", timezone: "Indian/Comoro", currency: "KMF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "CD", label: "Congo, Dem. Rep.", timezone: "Africa/Kinshasa", currency: "CDF", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "CG", label: "Congo, Rep.", timezone: "Africa/Brazzaville", currency: "XAF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "CI", label: "Côte dIvoire", timezone: "Africa/Abidjan", currency: "XOF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "DJ", label: "Djibouti", timezone: "Africa/Djibouti", currency: "DJF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "EG", label: "Egypt", timezone: "Africa/Cairo", currency: "EGP", minorUnitExponent: 2, tariffIsPartial: true, tier: "beta" as MarketTier },
  { countryCode: "GQ", label: "Equatorial Guinea", timezone: "Africa/Malabo", currency: "XAF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "ER", label: "Eritrea", timezone: "Africa/Asmara", currency: "ERN", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "SZ", label: "Eswatini", timezone: "Africa/Mbabane", currency: "SZL", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "ET", label: "Ethiopia", timezone: "Africa/Addis_Ababa", currency: "ETB", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "GA", label: "Gabon", timezone: "Africa/Libreville", currency: "XAF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "GM", label: "Gambia", timezone: "Africa/Banjul", currency: "GMD", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "GH", label: "Ghana", timezone: "Africa/Accra", currency: "GHS", minorUnitExponent: 2, tariffIsPartial: true, tier: "beta" as MarketTier },
  { countryCode: "GN", label: "Guinea", timezone: "Africa/Conakry", currency: "GNF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "GW", label: "Guinea-Bissau", timezone: "Africa/Bissau", currency: "XOF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "KE", label: "Kenya", timezone: "Africa/Nairobi", currency: "KES", minorUnitExponent: 2, tariffIsPartial: false, tier: "verified" as MarketTier },
  { countryCode: "LS", label: "Lesotho", timezone: "Africa/Maseru", currency: "LSL", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "LR", label: "Liberia", timezone: "Africa/Monrovia", currency: "LRD", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "LY", label: "Libya", timezone: "Africa/Tripoli", currency: "LYD", minorUnitExponent: 3, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "MG", label: "Madagascar", timezone: "Indian/Antananarivo", currency: "MGA", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "MW", label: "Malawi", timezone: "Africa/Blantyre", currency: "MWK", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "ML", label: "Mali", timezone: "Africa/Bamako", currency: "XOF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "MR", label: "Mauritania", timezone: "Africa/Nouakchott", currency: "MRU", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "MU", label: "Mauritius", timezone: "Indian/Mauritius", currency: "MUR", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "MA", label: "Morocco", timezone: "Africa/Casablanca", currency: "MAD", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "MZ", label: "Mozambique", timezone: "Africa/Maputo", currency: "MZN", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "NA", label: "Namibia", timezone: "Africa/Windhoek", currency: "NAD", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "NE", label: "Niger", timezone: "Africa/Niamey", currency: "XOF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "NG", label: "Nigeria", timezone: "Africa/Lagos", currency: "NGN", minorUnitExponent: 2, tariffIsPartial: true, tier: "beta" as MarketTier },
  { countryCode: "RW", label: "Rwanda", timezone: "Africa/Kigali", currency: "RWF", minorUnitExponent: 0, tariffIsPartial: true, tier: "beta" as MarketTier },
  { countryCode: "ST", label: "Sao Tome and Principe", timezone: "Africa/Sao_Tome", currency: "STN", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "SN", label: "Senegal", timezone: "Africa/Dakar", currency: "XOF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "SC", label: "Seychelles", timezone: "Indian/Mahe", currency: "SCR", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "SL", label: "Sierra Leone", timezone: "Africa/Freetown", currency: "SLE", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "SO", label: "Somalia", timezone: "Africa/Mogadishu", currency: "SOS", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "ZA", label: "South Africa", timezone: "Africa/Johannesburg", currency: "ZAR", minorUnitExponent: 2, tariffIsPartial: true, tier: "beta" as MarketTier },
  { countryCode: "SS", label: "South Sudan", timezone: "Africa/Juba", currency: "SSP", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "SD", label: "Sudan", timezone: "Africa/Khartoum", currency: "SDG", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "TZ", label: "Tanzania", timezone: "Africa/Dar_es_Salaam", currency: "TZS", minorUnitExponent: 2, tariffIsPartial: true, tier: "beta" as MarketTier },
  { countryCode: "TG", label: "Togo", timezone: "Africa/Lome", currency: "XOF", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "TN", label: "Tunisia", timezone: "Africa/Tunis", currency: "TND", minorUnitExponent: 3, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "UG", label: "Uganda", timezone: "Africa/Kampala", currency: "UGX", minorUnitExponent: 0, tariffIsPartial: true, tier: "beta" as MarketTier },
  { countryCode: "ZM", label: "Zambia", timezone: "Africa/Lusaka", currency: "ZMW", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "ZW", label: "Zimbabwe", timezone: "Africa/Harare", currency: "ZWG", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "DE", label: "Germany", timezone: "Europe/Berlin", currency: "EUR", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "GB", label: "United Kingdom", timezone: "Europe/London", currency: "GBP", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "ES", label: "Spain", timezone: "Europe/Madrid", currency: "EUR", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },
  { countryCode: "JP", label: "Japan", timezone: "Asia/Tokyo", currency: "JPY", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },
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
  /** Set when an in-place edit saved, so the form can confirm it. */
  saved?: boolean;
  fieldErrors?: Record<string, string>;
}

export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}
