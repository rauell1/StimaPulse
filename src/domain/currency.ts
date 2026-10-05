import type { SizingCatalog } from "./sizing/catalog";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";

// Exchange rates relative to USD (1 USD = X Local Currency)
// These are static fallbacks for the one-time template cloning engine.
const FX_RATES_TO_USD: Record<string, number> = {
  USD: 1,
  DZD: 135,
  AOA: 830,
  XOF: 600,
  BWP: 13.5,
  BIF: 2850,
  CVE: 100,
  XAF: 600,
  KMF: 450,
  CDF: 2750,
  DJF: 177,
  EGP: 47,
  ERN: 15,
  SZL: 19,
  ETB: 57,
  GMD: 68,
  GHS: 14,
  GNF: 8600,
  KES: 130,
  LSL: 19,
  LRD: 190,
  LYD: 4.8,
  MGA: 4500,
  MWK: 1750,
  MRU: 40,
  MUR: 46,
  MAD: 10,
  MZN: 64,
  NAD: 19,
  NGN: 1500,
  RWF: 1300,
  STN: 22,
  SCR: 14,
  SLE: 22,
  SOS: 570,
  ZAR: 19,
  SSP: 1500,
  SDG: 600,
  TZS: 2600,
  TND: 3.1,
  UGX: 3750,
  ZMW: 26,
  ZWG: 14,
  EUR: 0.9,
  GBP: 0.8,
  JPY: 150,
};

/**
 * Converts a minor unit amount from one currency to another.
 */
export function convertMoney(
  amountMinor: number,
  fromCurrency: string,
  toCurrency: string
): number {
  if (fromCurrency === toCurrency) return amountMinor;

  const fromMarket = SUPPORTED_MARKETS.find((m) => m.currency === fromCurrency);
  const toMarket = SUPPORTED_MARKETS.find((m) => m.currency === toCurrency);

  const fromExp = fromMarket?.minorUnitExponent ?? 2;
  const toExp = toMarket?.minorUnitExponent ?? 2;

  const fromRate = FX_RATES_TO_USD[fromCurrency];
  const toRate = FX_RATES_TO_USD[toCurrency];
  if (!fromRate || !toRate) throw new Error("No benchmark FX rate for this currency. Supply a reviewed same-currency catalog.");

  // Convert minor to major
  const amountMajor = amountMinor / Math.pow(10, fromExp);

  // Convert major to USD
  const amountUsd = amountMajor / fromRate;

  // Convert USD to target major
  const targetMajor = amountUsd * toRate;

  // Convert target major to minor and round to nearest integer
  return Math.round(targetMajor * Math.pow(10, toExp));
}

/**
 * Deep clones a catalog and mathematically translates all monetary values.
 */
export function translateCatalog(
  catalog: SizingCatalog,
  targetCurrency: string,
  targetRegion: string
): SizingCatalog {
  if (catalog.costBook.currency === targetCurrency && catalog.costBook.region === targetRegion) return catalog;

  const translate = (amount: number) =>
    convertMoney(amount, catalog.costBook.currency, targetCurrency);

  const cloned = JSON.parse(JSON.stringify(catalog)) as SizingCatalog;
  cloned.costBook.currency = targetCurrency;
  cloned.source = `${cloned.source}; benchmark FX estimate, requires price review`;
  cloned.governance = {...cloned.governance,reviewStatus:"draft",reviewedAt:null,notes:"Currency-converted benchmark estimate. Review local prices before publication."};
  cloned.costBook.region = targetRegion;
  
  // Translate panels
  for (const item of cloned.panels) {
    if (item.price !== null) item.price = translate(item.price);
  }
  
  // Translate inverters
  for (const item of cloned.inverters) {
    if (item.price !== null) item.price = translate(item.price);
  }
  
  // Translate batteries
  for (const item of cloned.batteries) {
    if (item.price !== null) item.price = translate(item.price);
  }
  
  // Translate cables
  for (const item of cloned.cables) {
    if (item.dcPricePerMeter !== null) item.dcPricePerMeter = translate(item.dcPricePerMeter);
    if (item.acPricePerMeter !== null) item.acPricePerMeter = translate(item.acPricePerMeter);
  }
  
  const monetaryKeys = [
    "mountingPerKwp", "mc4PerKwp", "dcCombinerPerInverter", "dcSpdPerInverter",
    "acDistributionBoard", "mccbPerInverter", "acSpd", "earthing", "containment",
    "batteryRackPerBank", "batteryFusePerBank", "batteryConnectorPerBank",
    "dcIsolatorPerInverter", "monitoringDonglePerInverter", "transport",
    "permittingPerSystem", "fireAndSafetyPerSystem", "civilWorksPerSystem",
    "generatorIntegrationPerSystem", "commissioningPerSystem",
  ] as const;
  for (const key of monetaryKeys) cloned.costBook[key] = translate(cloned.costBook[key]);

  return cloned;
}
