import type { SizingCatalog } from "./sizing/catalog";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";

// Exchange rates relative to USD (1 USD = X Local Currency)
// These are static fallbacks for the one-time template cloning engine.
const FX_RATES_TO_USD: Record<string, number> = {
  USD: 1,
  KES: 130, // 1 USD = 130 KES
  UGX: 3750, // 1 USD = 3750 UGX
  NGN: 1500, // 1 USD = 1500 NGN
  ZAR: 19,
  GHS: 14,
  RWF: 1300,
  TZS: 2600,
  EGP: 47,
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

  const fromRate = FX_RATES_TO_USD[fromCurrency] ?? 1;
  const toRate = FX_RATES_TO_USD[toCurrency] ?? 1;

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
  targetCurrency: string
): SizingCatalog {
  if (catalog.costBook.currency === targetCurrency) return catalog;

  const translate = (amount: number) =>
    convertMoney(amount, catalog.costBook.currency, targetCurrency);

  const cloned = JSON.parse(JSON.stringify(catalog)) as SizingCatalog;
  cloned.costBook.currency = targetCurrency;
  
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
  
  // Translate costBook
  for (const [key, value] of Object.entries(cloned.costBook)) {
    if (typeof value === "number") {
      (cloned.costBook as any)[key] = translate(value);
    }
  }

  return cloned;
}
