const COUNTRY_LOCALES: Record<string, string> = {
  KE: "en-KE",
  NG: "en-NG",
  ZA: "en-ZA",
  GH: "en-GH",
  RW: "en-RW",
  UG: "en-UG",
  TZ: "en-TZ",
  EG: "en-EG",
};

export function localeForCountry(countryCode?: string | null): string {
  return (countryCode && COUNTRY_LOCALES[countryCode]) || "en";
}

export function formatNumber(
  value: number,
  countryCode?: string | null,
  options: Intl.NumberFormatOptions = {},
): string {
  return new Intl.NumberFormat(localeForCountry(countryCode), options).format(value);
}

export function formatCurrencyAmount(
  amount: number,
  currency: string,
  countryCode?: string | null,
  maximumFractionDigits = 0,
): string {
  return new Intl.NumberFormat(localeForCountry(countryCode), {
    style: "currency",
    currency,
    currencyDisplay: "code",
    maximumFractionDigits,
  }).format(amount);
}

export function formatMoneyMinor(
  minor: number,
  currency: string,
  exponent: number,
  countryCode?: string | null,
): string {
  return formatCurrencyAmount(
    minor / 10 ** exponent,
    currency,
    countryCode,
    exponent === 0 ? 0 : 2,
  );
}

export function formatEnergy(kwh: number, countryCode?: string | null): string {
  return formatNumber(kwh, countryCode, { maximumFractionDigits: 1 }) + " kWh";
}
