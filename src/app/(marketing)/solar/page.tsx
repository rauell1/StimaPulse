import type { Metadata } from "next";
import Link from "next/link";
import { Badge, KpiGrid, KpiTile, SectionHeader } from "@/components/ui";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { COUNTIES, ZONE_LABEL, type CountyZone } from "@/features/marketing/counties";
import { pageMetadata } from "@/features/marketing/metadata";
import { JsonLd, absoluteUrl } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";

const title = "Solar in Kenya by county: sun hours, system size and savings";
const description = "StimaPulse solar, battery backup and EV charging planning for all 47 Kenyan counties, with each county's monthly solar resource, typical system output and a free calculator.";

export const metadata: Metadata = pageMetadata({
  title, description, path: "/solar",
  keywords: ["solar Kenya counties", "solar power Kenya", "peak sun hours Kenya", "solar panels Kenya by county", "solar irradiance Kenya", "best place for solar in Kenya"],
});

const ZONES: readonly CountyZone[] = ["highland", "lake-western", "coast", "semi-arid", "arid"];

const faqs: Faq[] = [
  { question: "Which part of Kenya is best for solar?", answer: "Arid and semi-arid northern and eastern counties such as Turkana, Marsabit, Wajir, Garissa and Kitui receive the strongest and steadiest sun. Every county has enough solar energy for practical systems; the highlands and lake basin simply see a deeper dip in the rainy and overcast months." },
  { question: "How many peak sun hours does Kenya get?", answer: "Averaged over the year, most of Kenya receives roughly 4.5 to 6.5 kWh per square metre per day, often called peak sun hours, with lower values in the cloudiest months. Each county page lists the monthly values for its county town." },
  { question: "Does solar work during the rainy season?", answer: "Yes, at lower output. Panels still produce on cloudy days, and systems are sized on the yearly total with a check that the weakest month still covers essential loads. Batteries or grid supply cover the shortfall." },
];

export default function SolarByCountyPage() {
  return <GuidePage path="/solar" eyebrow="Solar by county" seoTitle={title} description={description}
    title="Solar, county by county."
    intro="Kenya's solar resource changes from the cloudy highlands to the sunny north. Pick your county to see its monthly solar energy, what a typical system produces there, local design points and a calculator using your KPLC bill."
    faqs={faqs}
    childrenFirst
    sections={[
      { kicker: "Data", title: "Each county's own solar resource", text: "County pages use NASA POWER long-term modelled solar and temperature data for the county town, so output and sizing reflect local conditions." },
      { kicker: "Climate", title: "Design points by climate zone", text: "Coastal corrosion, dust in arid areas, rainy-season dips in the highlands and lightning around the lake basin each change how a system should be specified." },
    ]}>
    <section className={`${styles.tariffPulse} shell`} aria-label="Kenya solar coverage overview">
      <KpiGrid>
        <KpiTile tone="brand" label="Coverage" value="47 counties" detail="Every county headquarters modelled with NASA POWER" />
        <KpiTile tone="solar" label="Peak sun range" value="4.5 to 6.5 PSH" detail="Daily kWh/m² from highland valleys to northern plains" />
        <KpiTile tone="dark" label="Climate zones" value="5 zones" detail="Highland, lake basin, coastal, semi-arid and arid" />
        <KpiTile tone="default" label="Tariff engine" value="KPLC + EPRA" detail="Free bill-to-solar sizing calibrated for Kenya" />
      </KpiGrid>
    </section>
    <nav className={`${styles.countyZoneNav} shell`} aria-label="Jump to climate zone">
      <span>Climate zones</span>
      {ZONES.map(zone => {
        const count = COUNTIES.filter(county => county.zone === zone).length;
        return <a key={zone} href={`#zone-${zone}`}>{ZONE_LABEL[zone]} ({count})</a>;
      })}
    </nav>
    {ZONES.map(zone => {
      const zoneCounties = COUNTIES.filter(county => county.zone === zone);
      return <section key={zone} id={`zone-${zone}`} className={`${styles.countyList} shell`} aria-labelledby={`zone-heading-${zone}`}>
        <SectionHeader
          id={`zone-heading-${zone}`}
          kicker="Climate zone"
          title={`${ZONE_LABEL[zone]} counties`}
          action={<Badge variant="neutral">{zoneCounties.length} counties</Badge>}
        />
        <ul>{zoneCounties.map(county => <li key={county.slug}><Link href={`/solar/${county.slug}`}><strong>{county.name}</strong><span>Data for {county.town}</span></Link></li>)}</ul>
      </section>;
    })}
    <JsonLd data={{ "@type": "ItemList", name: "Solar planning by Kenyan county", itemListElement: COUNTIES.map((county, index) => ({ "@type": "ListItem", position: index + 1, name: `Solar in ${county.name} County`, url: absoluteUrl(`/solar/${county.slug}`) })) }} />
  </GuidePage>;
}
