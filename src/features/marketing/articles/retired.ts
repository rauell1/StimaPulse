/**
 * Articles merged into broader guides on 2026-10-17. Each old slug
 * permanently redirects to the article that now covers it (see
 * next.config.ts), so existing links and search results keep working.
 * Kept free of imports so next.config.ts can load it directly.
 */
export const RETIRED_ARTICLES: Readonly<Record<string, string>> = {
  "solar-for-shops-and-salons-kenya": "solar-for-businesses-and-institutions-kenya",
  "solar-for-hotels-and-lodges-kenya": "solar-for-businesses-and-institutions-kenya",
  "solar-for-health-clinics-kenya": "solar-for-businesses-and-institutions-kenya",
  "solar-for-schools-kenya": "solar-for-businesses-and-institutions-kenya",
  "solar-for-churches-and-mosques-kenya": "solar-for-businesses-and-institutions-kenya",
  "solar-for-apartments-common-areas-kenya": "solar-for-businesses-and-institutions-kenya",
  "solar-for-factories-kenya-case-study": "solar-for-businesses-and-institutions-kenya",
  "solar-for-poultry-farms-kenya": "solar-for-farms-kenya",
  "solar-milk-cooling-kenya": "solar-for-farms-kenya",
  "solar-cold-rooms-fresh-produce-kenya": "solar-for-farms-kenya",
  "solar-irrigation-smallholder-farms-kenya": "solar-for-farms-kenya",
  "solar-borehole-pump-vs-diesel": "solar-for-farms-kenya",
  "electric-boda-boda-vs-petrol-cost-per-km": "solar-for-ev-charging-kenya",
  "electric-bus-depot-charging-kenya": "solar-for-ev-charging-kenya",
  "solar-panel-cleaning-dust-losses-kenya": "compare-solar-quotes-kenya",
  "solar-lightning-surge-protection-kenya": "compare-solar-quotes-kenya",
  "solar-water-heater-vs-electric-shower": "how-many-solar-panels-for-my-house-kenya",
  "off-grid-solar-rural-home-kenya": "on-grid-off-grid-hybrid-inverter-kenya",
};
