import { ESTIMATE_ASSUMPTIONS } from "./solar-estimate";

/**
 * Kenya's 47 counties for the public county solar pages. Coordinates are the
 * county headquarters town, used to look up the modelled solar resource.
 * `zone` selects the climate-specific planning advice shown on each page.
 */
export type CountyZone = "coast" | "arid" | "semi-arid" | "highland" | "lake-western";

export interface County {
  slug: string;
  name: string;
  town: string;
  lat: number;
  lng: number;
  zone: CountyZone;
}

export const COUNTIES: readonly County[] = [
  { slug: "mombasa", name: "Mombasa", town: "Mombasa", lat: -4.04, lng: 39.67, zone: "coast" },
  { slug: "kwale", name: "Kwale", town: "Kwale", lat: -4.17, lng: 39.45, zone: "coast" },
  { slug: "kilifi", name: "Kilifi", town: "Kilifi", lat: -3.63, lng: 39.85, zone: "coast" },
  { slug: "tana-river", name: "Tana River", town: "Hola", lat: -1.5, lng: 40.03, zone: "arid" },
  { slug: "lamu", name: "Lamu", town: "Lamu", lat: -2.27, lng: 40.9, zone: "coast" },
  { slug: "taita-taveta", name: "Taita-Taveta", town: "Wundanyi", lat: -3.4, lng: 38.36, zone: "semi-arid" },
  { slug: "garissa", name: "Garissa", town: "Garissa", lat: -0.45, lng: 39.65, zone: "arid" },
  { slug: "wajir", name: "Wajir", town: "Wajir", lat: 1.75, lng: 40.06, zone: "arid" },
  { slug: "mandera", name: "Mandera", town: "Mandera", lat: 3.94, lng: 41.86, zone: "arid" },
  { slug: "marsabit", name: "Marsabit", town: "Marsabit", lat: 2.33, lng: 37.99, zone: "arid" },
  { slug: "isiolo", name: "Isiolo", town: "Isiolo", lat: 0.35, lng: 37.58, zone: "arid" },
  { slug: "meru", name: "Meru", town: "Meru", lat: 0.05, lng: 37.65, zone: "highland" },
  { slug: "tharaka-nithi", name: "Tharaka-Nithi", town: "Chuka", lat: -0.33, lng: 37.65, zone: "highland" },
  { slug: "embu", name: "Embu", town: "Embu", lat: -0.54, lng: 37.46, zone: "highland" },
  { slug: "kitui", name: "Kitui", town: "Kitui", lat: -1.37, lng: 38.01, zone: "semi-arid" },
  { slug: "machakos", name: "Machakos", town: "Machakos", lat: -1.52, lng: 37.26, zone: "semi-arid" },
  { slug: "makueni", name: "Makueni", town: "Wote", lat: -1.78, lng: 37.63, zone: "semi-arid" },
  { slug: "nyandarua", name: "Nyandarua", town: "Ol Kalou", lat: -0.27, lng: 36.38, zone: "highland" },
  { slug: "nyeri", name: "Nyeri", town: "Nyeri", lat: -0.42, lng: 36.95, zone: "highland" },
  { slug: "kirinyaga", name: "Kirinyaga", town: "Kerugoya", lat: -0.5, lng: 37.28, zone: "highland" },
  { slug: "muranga", name: "Murang'a", town: "Murang'a", lat: -0.72, lng: 37.15, zone: "highland" },
  { slug: "kiambu", name: "Kiambu", town: "Kiambu", lat: -1.17, lng: 36.83, zone: "highland" },
  { slug: "turkana", name: "Turkana", town: "Lodwar", lat: 3.12, lng: 35.6, zone: "arid" },
  { slug: "west-pokot", name: "West Pokot", town: "Kapenguria", lat: 1.24, lng: 35.11, zone: "semi-arid" },
  { slug: "samburu", name: "Samburu", town: "Maralal", lat: 1.1, lng: 36.7, zone: "arid" },
  { slug: "trans-nzoia", name: "Trans Nzoia", town: "Kitale", lat: 1.02, lng: 35.0, zone: "highland" },
  { slug: "uasin-gishu", name: "Uasin Gishu", town: "Eldoret", lat: 0.51, lng: 35.27, zone: "highland" },
  { slug: "elgeyo-marakwet", name: "Elgeyo-Marakwet", town: "Iten", lat: 0.67, lng: 35.51, zone: "highland" },
  { slug: "nandi", name: "Nandi", town: "Kapsabet", lat: 0.2, lng: 35.1, zone: "highland" },
  { slug: "baringo", name: "Baringo", town: "Kabarnet", lat: 0.49, lng: 35.74, zone: "semi-arid" },
  { slug: "laikipia", name: "Laikipia", town: "Rumuruti", lat: 0.27, lng: 36.54, zone: "semi-arid" },
  { slug: "nakuru", name: "Nakuru", town: "Nakuru", lat: -0.3, lng: 36.07, zone: "highland" },
  { slug: "narok", name: "Narok", town: "Narok", lat: -1.08, lng: 35.87, zone: "semi-arid" },
  { slug: "kajiado", name: "Kajiado", town: "Kajiado", lat: -1.85, lng: 36.79, zone: "semi-arid" },
  { slug: "kericho", name: "Kericho", town: "Kericho", lat: -0.37, lng: 35.29, zone: "highland" },
  { slug: "bomet", name: "Bomet", town: "Bomet", lat: -0.78, lng: 35.34, zone: "highland" },
  { slug: "kakamega", name: "Kakamega", town: "Kakamega", lat: 0.28, lng: 34.75, zone: "lake-western" },
  { slug: "vihiga", name: "Vihiga", town: "Mbale", lat: 0.08, lng: 34.72, zone: "lake-western" },
  { slug: "bungoma", name: "Bungoma", town: "Bungoma", lat: 0.56, lng: 34.56, zone: "lake-western" },
  { slug: "busia", name: "Busia", town: "Busia", lat: 0.46, lng: 34.11, zone: "lake-western" },
  { slug: "siaya", name: "Siaya", town: "Siaya", lat: 0.06, lng: 34.29, zone: "lake-western" },
  { slug: "kisumu", name: "Kisumu", town: "Kisumu", lat: -0.09, lng: 34.77, zone: "lake-western" },
  { slug: "homa-bay", name: "Homa Bay", town: "Homa Bay", lat: -0.53, lng: 34.46, zone: "lake-western" },
  { slug: "migori", name: "Migori", town: "Migori", lat: -1.06, lng: 34.47, zone: "lake-western" },
  { slug: "kisii", name: "Kisii", town: "Kisii", lat: -0.68, lng: 34.77, zone: "highland" },
  { slug: "nyamira", name: "Nyamira", town: "Nyamira", lat: -0.57, lng: 34.94, zone: "highland" },
  { slug: "nairobi", name: "Nairobi", town: "Nairobi", lat: -1.29, lng: 36.82, zone: "highland" },
];

export function countyBySlug(slug: string): County | undefined {
  return COUNTIES.find(county => county.slug === slug);
}

/** Nearest counties by straight-line distance, for internal links between neighbouring pages. */
export function nearbyCounties(county: County, count = 4): County[] {
  const distance = (other: County) => Math.hypot(other.lat - county.lat, (other.lng - county.lng) * Math.cos(county.lat * Math.PI / 180));
  return COUNTIES.filter(other => other.slug !== county.slug).sort((a, b) => distance(a) - distance(b)).slice(0, count);
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

type MonthlyResource = { monthlyPeakSunHours: readonly number[]; monthlyAmbientTempC: readonly number[] };

/**
 * Figures shown on a county page: the county's modelled resource when the
 * lookup succeeded, otherwise the national resource with `countyData: false`
 * so the page labels it as national rather than local.
 */
export function countySolarSummary(countyResource: MonthlyResource | null, national: MonthlyResource, exampleKwp: number) {
  const source = countyResource ?? national;
  const monthly = [...source.monthlyPeakSunHours];
  const temperatures = [...source.monthlyAmbientTempC];
  const pr = ESTIMATE_ASSUMPTIONS.performanceRatio;
  const annual = monthly.reduce((sum, value) => sum + value, 0) / monthly.length;
  const output = monthly.map((psh, i) => exampleKwp * psh * pr * DAYS_IN_MONTH[i]);
  // A home using 300 kWh a month with half of it in daylight.
  const homeKwp = 300 * 12 / 365 * 0.5 / (annual * pr);
  return {
    countyData: countyResource !== null,
    monthly, temperatures, annual, output,
    yearly: output.reduce((sum, value) => sum + value, 0),
    best: monthly.indexOf(Math.max(...monthly)),
    worst: monthly.indexOf(Math.min(...monthly)),
    homeKwp,
    homePanels: Math.ceil(homeKwp * 1000 / ESTIMATE_ASSUMPTIONS.panelWatts),
  };
}

export const ZONE_LABEL: Record<CountyZone, string> = {
  coast: "Coastal",
  arid: "Arid",
  "semi-arid": "Semi-arid",
  highland: "Highland",
  "lake-western": "Lake basin and western",
};

/** Planning advice that differs by climate zone; each entry is one guide section on the county page. */
export const ZONE_ADVICE: Record<CountyZone, readonly { kicker: string; title: string; text: string; href?: string; linkLabel?: string }[]> = {
  coast: [
    { kicker: "Corrosion", title: "Specify for salt air", text: "Within a few kilometres of the sea, salt spray corrodes standard fixings and enclosures. Specify marine-grade or hot-dip galvanised mounting, stainless fasteners and outdoor-rated, sealed enclosures for inverters and isolators." },
    { kicker: "Heat", title: "Allow for warm, humid days", text: "High year-round temperatures reduce panel output a little and shorten battery life if batteries sit in hot rooms. Ventilate inverter and battery spaces and keep them out of direct sun." },
    { kicker: "Tourism and hospitality", title: "Daytime loads suit solar", text: "Hotels, resorts and offices with daytime cooling, laundry and kitchen loads use most of their solar on site, which gives the strongest savings.", href: "/commercial-solar", linkLabel: "Commercial solar guide" },
  ],
  arid: [
    { kicker: "Resource", title: "Some of Kenya's strongest sun", text: "Arid counties receive high, steady solar energy, so each panel produces more than in the highlands. Plan the array for the hottest months, when heat derates output." },
    { kicker: "Dust", title: "Plan for cleaning", text: "Dust and sand settle on panels and can cut output noticeably between rains. Budget for regular cleaning and choose a tilt that sheds dust and rain." },
    { kicker: "Off-grid", title: "Solar first, diesel as backup", text: "Many sites are far from the grid or have weak supply. Solar with batteries or water storage usually costs less per kWh than running a diesel generator.", href: "/solar-water-pumping", linkLabel: "Solar water pumping" },
  ],
  "semi-arid": [
    { kicker: "Resource", title: "Strong, reliable sun", text: "Semi-arid counties get high solar energy for most of the year with short rainy seasons, which makes solar output predictable and payback faster." },
    { kicker: "Water", title: "Pumping and irrigation", text: "Boreholes and irrigation are a common use for solar here. Storing water in a tank is often cheaper than storing electricity in batteries.", href: "/solar-water-pumping", linkLabel: "Solar water pumping" },
    { kicker: "Supply", title: "Backup where the grid is weak", text: "Outages and long feeder lines are common outside towns. Size battery backup for the loads that must keep running.", href: "/battery-storage", linkLabel: "Battery storage guide" },
  ],
  highland: [
    { kicker: "Seasons", title: "Plan for the cloudy months", text: "Highland output dips during the long rains and the cool, overcast June to August period. Size the system on the yearly total and check that the low months still cover essential loads." },
    { kicker: "Cooler air", title: "Cool temperatures help panels", text: "Panels lose efficiency as they heat up, so cooler highland air partly offsets the cloudier months." },
    { kicker: "Grid and tariffs", title: "Savings at KPLC rates", text: "Most sites are on the grid, so savings come from replacing energy you would otherwise buy at your all-in KPLC rate, plus backup during outages.", href: "/kenya-electricity-tariffs", linkLabel: "Kenya electricity tariffs" },
  ],
  "lake-western": [
    { kicker: "Rain", title: "Frequent afternoon storms", text: "The Lake Victoria basin and western highlands see frequent rain and afternoon thunderstorms. Fit surge protection on both DC and AC sides and good earthing." },
    { kicker: "Agriculture", title: "Cold storage and processing", text: "Farms, cooperatives and fish landing sites use solar for cooling, milling and processing, where daytime loads match solar output." },
    { kicker: "Mobility", title: "Electric boda bodas", text: "Electric motorcycles are a growing market. Daytime solar charging or battery swapping stations can cut charging costs.", href: "/ev-charging", linkLabel: "EV charging planning" },
  ],
};
