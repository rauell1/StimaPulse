import { solarForBusinessesAndInstitutionsKenya } from "./posts/solar-for-businesses-and-institutions-kenya";
import { solarForFarmsKenya } from "./posts/solar-for-farms-kenya";
import { howToReadKplcBill } from "./posts/how-to-read-kplc-bill";
import { solarFinancingCashLoanPpaKenya } from "./posts/solar-financing-cash-loan-ppa-kenya";
import { howManySolarPanelsForMyHouseKenya } from "./posts/how-many-solar-panels-for-my-house-kenya";
import { lithiumVsLeadAcidBatteryCostKenya } from "./posts/lithium-vs-lead-acid-battery-cost-kenya";
import { onGridOffGridHybridInverterKenya } from "./posts/on-grid-off-grid-hybrid-inverter-kenya";
import { dieselGeneratorVsSolarHybrid } from "./posts/diesel-generator-vs-solar-hybrid";
import { compareSolarQuotesKenya } from "./posts/compare-solar-quotes-kenya";
import { kplcDemandChargesCiCustomers } from "./posts/kplc-demand-charges-ci-customers";
import { kplcTimeOfUseLoadShifting } from "./posts/kplc-time-of-use-load-shifting";
import { solarPaybackPeriodKenya } from "./posts/solar-payback-period-kenya";
import { batteryBackupKplcOutages } from "./posts/battery-backup-kplc-outages";
import { kplcBillCostPerKwhOctober2026 } from "./posts/kplc-bill-cost-per-kwh-october-2026";
import { solarForEvChargingKenya } from "./posts/solar-for-ev-charging-kenya";
import type { Article } from "./types";

export type { Article } from "./types";

/**
 * Published articles, newest first. To publish, add a post file under
 * posts/ and list it here; the index, sitemap, feed, llms.txt and share
 * images pick it up automatically.
 */
export const ARTICLES: readonly Article[] = [solarForBusinessesAndInstitutionsKenya, solarForFarmsKenya, howToReadKplcBill, solarFinancingCashLoanPpaKenya, howManySolarPanelsForMyHouseKenya, lithiumVsLeadAcidBatteryCostKenya, onGridOffGridHybridInverterKenya, dieselGeneratorVsSolarHybrid, solarPaybackPeriodKenya, compareSolarQuotesKenya, kplcTimeOfUseLoadShifting, kplcDemandChargesCiCustomers, batteryBackupKplcOutages, solarForEvChargingKenya, kplcBillCostPerKwhOctober2026]
  .sort((a, b) => b.published.localeCompare(a.published) || a.slug.localeCompare(b.slug));

export function articleBySlug(slug: string): Article | undefined {
  return ARTICLES.find(article => article.slug === slug);
}

export function formatArticleDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
