import { solarIrrigationSmallholderFarmsKenya } from "./posts/solar-irrigation-smallholder-farms-kenya";
import { solarForFactoriesKenyaCaseStudy } from "./posts/solar-for-factories-kenya-case-study";
import { howToReadKplcBill } from "./posts/how-to-read-kplc-bill";
import { solarColdRoomsFreshProduceKenya } from "./posts/solar-cold-rooms-fresh-produce-kenya";
import { offGridSolarRuralHomeKenya } from "./posts/off-grid-solar-rural-home-kenya";
import { solarForShopsAndSalonsKenya } from "./posts/solar-for-shops-and-salons-kenya";
import { solarForChurchesAndMosquesKenya } from "./posts/solar-for-churches-and-mosques-kenya";
import { electricBusDepotChargingKenya } from "./posts/electric-bus-depot-charging-kenya";
import { solarPanelCleaningDustLossesKenya } from "./posts/solar-panel-cleaning-dust-losses-kenya";
import { solarForApartmentsCommonAreasKenya } from "./posts/solar-for-apartments-common-areas-kenya";
import { solarFinancingCashLoanPpaKenya } from "./posts/solar-financing-cash-loan-ppa-kenya";
import { solarLightningSurgeProtectionKenya } from "./posts/solar-lightning-surge-protection-kenya";
import { solarForPoultryFarmsKenya } from "./posts/solar-for-poultry-farms-kenya";
import { solarMilkCoolingKenya } from "./posts/solar-milk-cooling-kenya";
import { solarForHotelsAndLodgesKenya } from "./posts/solar-for-hotels-and-lodges-kenya";
import { howManySolarPanelsForMyHouseKenya } from "./posts/how-many-solar-panels-for-my-house-kenya";
import { lithiumVsLeadAcidBatteryCostKenya } from "./posts/lithium-vs-lead-acid-battery-cost-kenya";
import { onGridOffGridHybridInverterKenya } from "./posts/on-grid-off-grid-hybrid-inverter-kenya";
import { solarWaterHeaterVsElectricShower } from "./posts/solar-water-heater-vs-electric-shower";
import { electricBodaBodaVsPetrolCostPerKm } from "./posts/electric-boda-boda-vs-petrol-cost-per-km";
import { dieselGeneratorVsSolarHybrid } from "./posts/diesel-generator-vs-solar-hybrid";
import { compareSolarQuotesKenya } from "./posts/compare-solar-quotes-kenya";
import { kplcDemandChargesCiCustomers } from "./posts/kplc-demand-charges-ci-customers";
import { kplcTimeOfUseLoadShifting } from "./posts/kplc-time-of-use-load-shifting";
import { solarForHealthClinicsKenya } from "./posts/solar-for-health-clinics-kenya";
import { solarPaybackPeriodKenya } from "./posts/solar-payback-period-kenya";
import { solarForSchoolsKenya } from "./posts/solar-for-schools-kenya";
import { solarBoreholePumpVsDiesel } from "./posts/solar-borehole-pump-vs-diesel";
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
export const ARTICLES: readonly Article[] = [solarIrrigationSmallholderFarmsKenya, solarForFactoriesKenyaCaseStudy, howToReadKplcBill, solarColdRoomsFreshProduceKenya, offGridSolarRuralHomeKenya, solarForShopsAndSalonsKenya, solarForChurchesAndMosquesKenya, electricBusDepotChargingKenya, solarPanelCleaningDustLossesKenya, solarForApartmentsCommonAreasKenya, solarFinancingCashLoanPpaKenya, solarLightningSurgeProtectionKenya, solarForPoultryFarmsKenya, solarMilkCoolingKenya, solarForHotelsAndLodgesKenya, howManySolarPanelsForMyHouseKenya, solarWaterHeaterVsElectricShower, lithiumVsLeadAcidBatteryCostKenya, onGridOffGridHybridInverterKenya, electricBodaBodaVsPetrolCostPerKm, dieselGeneratorVsSolarHybrid, solarForHealthClinicsKenya, solarPaybackPeriodKenya, compareSolarQuotesKenya, kplcTimeOfUseLoadShifting, kplcDemandChargesCiCustomers, solarForSchoolsKenya, solarBoreholePumpVsDiesel, batteryBackupKplcOutages, solarForEvChargingKenya, kplcBillCostPerKwhOctober2026]
  .sort((a, b) => b.published.localeCompare(a.published) || a.slug.localeCompare(b.slug));

export function articleBySlug(slug: string): Article | undefined {
  return ARTICLES.find(article => article.slug === slug);
}

export function formatArticleDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
