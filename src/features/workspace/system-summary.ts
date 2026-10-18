/**
 * One plain sentence describing a suggested system, for people who do not
 * know model codes: "About 10.5 kW of solar, a 13.8 kWh battery, about
 * KES 1.9 million".
 */
export function approximateMoney(currency: string, amount: number, locale = "en"): string {
  if (!Number.isFinite(amount) || amount <= 0) return "";
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    return `${currency} ${millions.toLocaleString(locale, { maximumFractionDigits: millions >= 100 ? 0 : 1 })} million`;
  }
  const rounded = amount >= 10_000 ? Math.round(amount / 1000) * 1000 : Math.round(amount);
  return `${currency} ${rounded.toLocaleString(locale, { maximumFractionDigits: 0 })}`;
}

export function systemSummarySentence({
  solarKwp,
  batteryKwh,
  currency,
  cost,
  locale = "en",
}: {
  solarKwp: number;
  batteryKwh: number;
  currency: string;
  cost: number | null;
  locale?: string;
}): string {
  const parts = [
    solarKwp > 0 ? `About ${solarKwp.toFixed(1)} kW of solar` : "No solar panels",
    batteryKwh > 0 ? `a ${batteryKwh.toFixed(1)} kWh battery` : "no battery",
  ];
  const money = cost !== null ? approximateMoney(currency, cost, locale) : "";
  if (money) parts.push(`about ${money}`);
  return parts.join(", ");
}
