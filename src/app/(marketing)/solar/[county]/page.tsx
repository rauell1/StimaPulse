import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, DataTableWrap, KpiGrid, KpiTile, SectionHeader } from "@/components/ui";
import { solarResourceFor } from "@/domain/solar-resource";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { SolarCalculator } from "@/features/marketing/components/solar-calculator";
import { ZONE_ADVICE, ZONE_LABEL, countyBySlug, countySolarSummary, nearbyCounties } from "@/features/marketing/counties";
import { pageMetadata } from "@/features/marketing/metadata";
import { ESTIMATE_ASSUMPTIONS } from "@/features/marketing/solar-estimate";
import { publicCalculatorTariffs } from "@/features/marketing/solar-estimate-rates";
import { JsonLd, absoluteUrl } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";
import { fetchSolarResource } from "@/lib/solar/nasa-power";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const EXAMPLE_KWP = 5;
const fmt = (value: number, digits = 0) => value.toLocaleString("en-KE", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const revalidate = 86400;

export async function generateMetadata({ params }: PageProps<"/solar/[county]">): Promise<Metadata> {
  const county = countyBySlug((await params).county);
  if (!county) return {};
  return pageMetadata({
    title: `Solar in ${county.name} County: system size, battery backup and savings`,
    description: `Plan solar panels, battery backup and EV charging in ${county.name} County, Kenya. Monthly solar data for ${county.town}, what a ${EXAMPLE_KWP} kW system produces, and a free calculator using KPLC tariffs.`,
    path: `/solar/${county.slug}`,
    keywords: [`solar ${county.name}`, `solar panels ${county.town}`, `solar system ${county.name} county`, `solar power ${county.town}`, `solar battery backup ${county.town}`, `solar water pump ${county.name}`, `EV charging ${county.town}`, `peak sun hours ${county.town}`],
  });
}

/** Solar planning page for one Kenyan county, using the county town's modelled solar resource when it is available. */
export default async function CountySolarPage({ params }: PageProps<"/solar/[county]">) {
  const county = countyBySlug((await params).county);
  if (!county) notFound();

  const lookup = await fetchSolarResource(county.lat, county.lng);
  const { monthly, temperatures, annual, output, yearly, best, worst, homeKwp, homePanels, countyData } = countySolarSummary(lookup.ok ? lookup : null, solarResourceFor("KE"), EXAMPLE_KWP);
  // Without county data the figures are national, so the wording must not attribute them to the county town.
  const where = countyData ? county.town : "Kenya on average";
  const sourceLabel = countyData ? `NASA POWER long-term modelled data for ${county.town}` : "Kenya's national average solar resource";
  const pr = ESTIMATE_ASSUMPTIONS.performanceRatio;
  const { tariffs, defaultTariff } = publicCalculatorTariffs();
  const path = `/solar/${county.slug}`;
  const title = `Solar in ${county.name} County: system size, battery backup and savings`;
  const description = `Plan solar panels, battery backup and EV charging in ${county.name} County, Kenya, from ${county.town}'s monthly solar resource and reviewed KPLC tariffs.`;

  const faqs: Faq[] = [
    { question: `How much sun does ${county.name} get for solar?`, answer: `${countyData ? county.town : "County data is temporarily unavailable. Kenya on average"} receives about ${fmt(annual, 1)} kWh of solar energy per square metre per day on average (${fmt(annual, 1)} peak sun hours). ${MONTHS[best]} is the strongest month at ${fmt(monthly[best], 1)} and ${MONTHS[worst]} the weakest at ${fmt(monthly[worst], 1)}. Source: ${sourceLabel}.` },
    { question: `How much does a ${EXAMPLE_KWP} kW solar system produce in ${county.name}?`, answer: `About ${fmt(yearly)} kWh a year, or ${fmt(yearly / 365, 1)} kWh a day on average, assuming a ${Math.round(pr * 100)}% performance ratio for heat, dust, wiring and inverter losses${countyData ? "" : ", using Kenya's national average while county data is unavailable"}. Output ranges from about ${fmt(output[worst])} kWh in ${MONTHS[worst]} to ${fmt(output[best])} kWh in ${MONTHS[best]}.` },
    { question: `How many solar panels does a home in ${county.name} need?`, answer: `A home using 300 kWh a month with half of it in daylight needs about ${fmt(homeKwp, 1)} kW of solar for its daytime use, which is ${homePanels} panels of ${ESTIMATE_ASSUMPTIONS.panelWatts} W. Covering evening use as well needs a battery and a larger array. Use the calculator on this page with your own bill.` },
    { question: `Can StimaPulse plan a solar, battery or EV charging project in ${county.name}?`, answer: `Yes. StimaPulse sizes solar, storage and EV charging for homes, schools, businesses and fleets anywhere in ${county.name} County, using your bills or meter data, the site's own solar resource and real equipment. A licensed engineer must verify the final design before installation.` },
  ];

  return <GuidePage path={path} eyebrow={`${county.name} County`} seoTitle={title} description={description}
    parent={{ name: "Solar by county", path: "/solar" }}
    title={`Solar power in ${county.name} County.`}
    intro={`What solar, battery backup and EV charging look like in ${county.name}: ${county.town === county.name ? "the county's" : `${county.town}'s`} solar resource month by month, what a typical system produces, local design points for a ${ZONE_LABEL[county.zone].toLowerCase()} climate, and a calculator using your KPLC bill.`}
    faqs={faqs}
    childrenFirst
    sections={[
      { kicker: "Solar resource", title: `${fmt(annual, 1)} peak sun hours a day`, text: `${where} receives ${fmt(annual, 1)} kWh/m² of solar energy a day, so each kilowatt of panels produces roughly ${fmt(annual * pr * 365)} kWh a year. ${MONTHS[worst]} is the weakest month; size essential loads to still work then.` },
      ...ZONE_ADVICE[county.zone],
    ]}>
    <section className={`${styles.tariffPulse} shell`} aria-label={`${county.name} solar highlights`}>
      <KpiGrid>
        <KpiTile
          tone="solar"
          label="Daily peak sun"
          value={`${fmt(annual, 1)} PSH`}
          detail={`${MONTHS[best]} peak ${fmt(monthly[best], 1)} · ${MONTHS[worst]} low ${fmt(monthly[worst], 1)}`}
        />
        <KpiTile
          tone="dark"
          label={`${EXAMPLE_KWP} kW annual yield`}
          value={`${fmt(yearly)} kWh`}
          detail={`Avg ${fmt(yearly / 365, 1)} kWh/day at ${Math.round(pr * 100)}% PR`}
        />
        <KpiTile
          tone="brand"
          label="300 kWh/mo home"
          value={`${fmt(homeKwp, 1)} kWp`}
          detail={`${homePanels} × ${ESTIMATE_ASSUMPTIONS.panelWatts} W daytime panels`}
        />
        <KpiTile
          tone="default"
          label="Climate zone"
          value={ZONE_LABEL[county.zone]}
          detail={`${county.town} (${county.lat.toFixed(2)}°, ${county.lng.toFixed(2)}°)`}
        />
      </KpiGrid>
    </section>
    <SolarCalculator
      tariffs={tariffs}
      defaultTariff={defaultTariff}
      monthlyPeakSunHours={monthly}
      resourceLabel={sourceLabel}
      heading={`Estimate a system in ${county.name}`}
      start={{ countySlug: county.slug }}
    />
    <section className={`${styles.tariffs} shell`} aria-labelledby="resource-heading">
      <SectionHeader
        id="resource-heading"
        kicker="Monthly irradiance"
        title={`Monthly solar resource in ${county.town}`}
        subtitle={countyData
          ? `Long-term average daily solar energy on a horizontal surface and air temperature from NASA POWER, with the output of an example ${EXAMPLE_KWP} kW system. Near the equator a low-tilt array receives close to the horizontal value.`
          : `County data is temporarily unavailable, so this table shows Kenya's national average. Reload later for ${county.town}'s own values.`}
        action={<Badge variant={countyData ? "brand" : "neutral"}>{countyData ? "NASA POWER" : "Kenya average"}</Badge>}
      />
      <DataTableWrap>
        <table>
          <thead><tr><th scope="col">Month</th><th scope="col">Solar energy (kWh/m²/day)</th><th scope="col">Air temperature (°C)</th><th scope="col">{EXAMPLE_KWP} kW system output (kWh)</th></tr></thead>
          <tbody>{MONTHS.map((month, i) => <tr key={month}>
            <th scope="row">
              <span className={styles.monthBadgeRow}>
                <span>{month}</span>
                {i === best && <Badge variant="solar">Peak</Badge>}
                {i === worst && <Badge variant="neutral">Low</Badge>}
              </span>
            </th>
            <td><span className={styles.tariffRate}>{fmt(monthly[i], 2)}</span></td>
            <td><span className={styles.tariffRate}>{fmt(temperatures[i], 1)}</span></td>
            <td><span className={styles.tariffRatePrimary}>{fmt(output[i])}</span></td>
          </tr>)}</tbody>
          <tfoot><tr>
            <th scope="row">Year</th>
            <td><span className={styles.tariffRate}>{fmt(annual, 2)} average</span></td>
            <td><span className={styles.tariffRate}>{fmt(temperatures.reduce((s, t) => s + t, 0) / 12, 1)} average</span></td>
            <td><span className={styles.tariffRatePrimary}>{fmt(yearly)}</span></td>
          </tr></tfoot>
        </table>
      </DataTableWrap>
    </section>
    <section className={`${styles.related} shell`} aria-labelledby="nearby-heading"><h2 id="nearby-heading">Nearby counties</h2><ul>{nearbyCounties(county).map(other => <li key={other.slug}><Link href={`/solar/${other.slug}`}><strong>Solar in {other.name}</strong><span>{ZONE_LABEL[other.zone]} climate, county town {other.town}.</span></Link></li>)}</ul></section>
    <JsonLd data={{ "@type": "Service", name: `Solar, battery and EV charging planning in ${county.name} County`, serviceType: "Solar PV, battery storage and EV charging planning", url: absoluteUrl(path), provider: { "@id": `${absoluteUrl("/").replace(/\/$/, "")}/#organization` }, areaServed: { "@type": "AdministrativeArea", name: `${county.name} County, Kenya`, geo: { "@type": "GeoCoordinates", latitude: county.lat, longitude: county.lng } } }} />
  </GuidePage>;
}
