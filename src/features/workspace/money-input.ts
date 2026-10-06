import { SUPPORTED_MARKETS } from "./schemas";

export function currencyExponent(currency: string): number {
  const market = SUPPORTED_MARKETS.find((item) => item.currency === currency);
  if (!market) throw new Error("Choose a supported currency.");
  return market.minorUnitExponent;
}

/** Parse the amount exactly once, without floating-point rounding or silent truncation. */
export function moneyInputToMinor(value: unknown, currency: string): number {
  const exponent = currencyExponent(currency);
  if (typeof value !== "string" || value.length > 32 || !/^\d+(?:\.\d+)?$/.test(value.trim())) {
    throw new Error("Enter a positive amount or zero, using a decimal point where needed.");
  }
  const [whole, fraction = ""] = value.trim().split(".");
  if (fraction.length > exponent) {
    throw new Error(exponent === 0 ? `${currency} amounts must be whole numbers.` : `Use no more than ${exponent} decimal places for ${currency}.`);
  }
  const minor = BigInt(whole) * BigInt(10) ** BigInt(exponent) + BigInt(fraction.padEnd(exponent, "0") || "0");
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("That amount is too large. Enter a smaller amount.");
  return Number(minor);
}

export class MoneyFieldError extends Error {
  constructor(message: string, readonly field: string) { super(message); }
}
export function formMoneyInput(data: FormData, field: string, currency: string): number {
  try { return moneyInputToMinor(data.get(field),currency); }
  catch(error) { throw new MoneyFieldError(error instanceof Error ? error.message : "Check this amount.",field); }
}
