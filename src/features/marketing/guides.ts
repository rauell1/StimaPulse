/** Public solar, storage and EV guides. One list drives navigation, the hub, sitemap and llms.txt. */
export const GUIDES = [
  { path: "/tools/solar-calculator", label: "Solar and EV calculator", summary: "Estimate panels, inverter, battery, EV charging energy and savings from your KPLC bill." },
  { path: "/solar", label: "Solar by county", summary: "Monthly solar resource, system output and design points for each of Kenya's 47 counties." },
  { path: "/solar-sizing", label: "Solar PV and battery sizing", summary: "Size panels, inverters and batteries from your real load and site solar data." },
  { path: "/battery-storage", label: "Battery backup and storage", summary: "Plan backup hours for outages, choose usable capacity and avoid undersized banks." },
  { path: "/ev-charging", label: "EV charging infrastructure", summary: "Plan depot, workplace and public charging for electric fleets, buses and motorcycles." },
  { path: "/commercial-solar", label: "Commercial and industrial solar", summary: "Cut demand charges and daytime costs for factories, offices, hotels and hospitals." },
  { path: "/solar-water-pumping", label: "Solar water pumping", summary: "Size borehole pumps, PV arrays and storage tanks from head and daily demand." },
  { path: "/kenya-electricity-tariffs", label: "Kenya electricity tariffs", summary: "Reviewed KPLC domestic, commercial, industrial and e-mobility tariff rates." },
] as const;

export type GuidePath = (typeof GUIDES)[number]["path"];
