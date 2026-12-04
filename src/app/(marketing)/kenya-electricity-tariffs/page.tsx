import type { Metadata } from "next";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { Badge, DataTableWrap, KpiGrid, KpiTile, SectionHeader } from "@/components/ui";
import { pageMetadata } from "@/features/marketing/metadata";
import { formatArticleDate } from "@/features/marketing/articles";
import { JsonLd, absoluteUrl } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";
import { latestFuelPrices, previousFuelPrices } from "@/domain/fuel-prices";
import { APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_EMOBILITY_STATION, EPRA_KPLC_EMOBILITY_TOU, computeAllInRate, type ReviewedTariffProfile } from "@/domain/tariffs";

const title = "Kenya electricity tariffs (KPLC) for solar and EV planning";
const description = "StimaPulse's reviewed Kenya Power (KPLC) tariff rates for domestic, small commercial, commercial and industrial, and e-mobility EV charging customers, with time-of-use windows, demand charges and estimated all-in rates.";

export const metadata: Metadata = pageMetadata({
  title, description, path: "/kenya-electricity-tariffs",
  keywords: ["KPLC tariffs", "Kenya Power tariff rates", "electricity cost per kWh Kenya", "KPLC commercial tariff", "CI1 CI2 CI3 tariff", "e-mobility tariff Kenya", "EV charging tariff Kenya", "time of use tariff Kenya", "KPLC demand charge"],
});

const PROFILES: readonly ReviewedTariffProfile[] = [...APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_EMOBILITY_TOU, EPRA_KPLC_EMOBILITY_STATION];
const kes = (minor: number) => `KES ${(minor / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fuel = latestFuelPrices();
const previousFuel = previousFuelPrices();
const fuelEnd = fuel.effectiveTo ?? (() => { const d = new Date(`${fuel.effectiveFrom}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1, 14); return d.toISOString().slice(0, 10); })();
const fuelRows = [
  { label: "Super petrol", price: fuel.superPetrolMinor, previous: previousFuel?.superPetrolMinor ?? null },
  { label: "Diesel", price: fuel.dieselMinor, previous: previousFuel?.dieselMinor ?? null },
  { label: "Kerosene", price: fuel.keroseneMinor, previous: previousFuel?.keroseneMinor ?? null },
];
const change = (minor: number) => minor === 0 ? "No change" : `${minor > 0 ? "Up" : "Down"} ${kes(Math.abs(minor))}`;
/** Reads an ISO date such as 2026-10-07 as "7 October 2026". */
const date = (iso: string) => /^\d{4}-\d{2}-\d{2}/.test(iso) ? formatArticleDate(iso.slice(0, 10)) : iso;
const hour = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

/** Groups energy windows by price, joining the overnight band across midnight, so a time-of-use day reads as peak and off-peak. */
function bands(profile: ReviewedTariffProfile) {
  const byPrice = new Map<number, { startHour: number; endHour: number }[]>();
  for (const window of profile.structure.energyWindows) byPrice.set(window.pricePerKwhMinor, [...(byPrice.get(window.pricePerKwhMinor) ?? []), window]);
  return [...byPrice.entries()].sort((a, b) => b[0] - a[0]).map(([price, windows]) => {
    if (byPrice.size === 1) return { price, ranges: "All day" };
    const sorted = [...windows].sort((a, b) => a.startHour - b.startHour);
    const first = sorted[0], last = sorted.at(-1)!;
    const joined = sorted.length > 1 && first.startHour === 0 && last.endHour === 24
      ? [{ startHour: last.startHour, endHour: first.endHour }, ...sorted.slice(1, -1)]
      : sorted;
    return { price, ranges: joined.map(w => `${hour(w.startHour)} to ${hour(w.endHour)}`).join(", ") };
  });
}

const faqs: Faq[] = [
  { question: "What does electricity cost per kWh in Kenya?", answer: "It depends on your KPLC customer class and, for time-of-use customers, the time of day. Your bill also adds the fuel cost charge, statutory levies and 16% VAT on top of the base energy rate. The table on this page shows reviewed base rates and an estimated all-in rate for each class." },
  { question: "What is the KPLC e-mobility tariff?", answer: "It is a dedicated tariff for EV charging connections. The time-of-use version charges a lower rate at night (22:00 to 06:00) than during the day, which makes overnight depot charging cheaper." },
  { question: "What are KPLC demand charges?", answer: "Commercial and industrial customers (CI classes) pay a monthly charge based on their maximum demand in addition to energy charges. Reducing peaks with batteries or load scheduling can lower this part of the bill." },
  { question: "Why does my bill differ from the base tariff?", answer: "The base rate excludes the monthly fuel cost charge, foreign exchange and inflation adjustments, other levies and VAT, several of which change month to month. The all-in figures here are estimates using the surcharge values at the last review date." },
  { question: "How does StimaPulse use these tariffs?", answer: "Solar, battery and EV charging scenarios are priced against the reviewed tariff for your customer class, including time-of-use windows and demand charges, so savings and payback reflect your real bill structure." },
];

export default function KenyaTariffsPage() {
  const reviewed = PROFILES.map(p => p.lastReviewed).sort().at(-1);
  const scProfile = PROFILES.find(p => p.slug.includes("sc")) ?? PROFILES[0];
  const ciProfile = PROFILES.find(p => p.slug.includes("ci1")) ?? PROFILES[0];
  const scBands = bands(scProfile);
  const ciBands = bands(ciProfile);
  const evBands = bands(EPRA_KPLC_EMOBILITY_TOU);
  const scAllIn = scProfile.structure.surcharges ? computeAllInRate(scBands[0].price, scProfile.structure.surcharges) : scBands[0].price;
  const ciAllIn = ciProfile.structure.surcharges ? computeAllInRate(ciBands[0].price, ciProfile.structure.surcharges) : ciBands[0].price;
  const evOffPeak = evBands.at(-1)!;
  const evOffPeakAllIn = EPRA_KPLC_EMOBILITY_TOU.structure.surcharges
    ? computeAllInRate(evOffPeak.price, EPRA_KPLC_EMOBILITY_TOU.structure.surcharges)
    : evOffPeak.price;

  return <GuidePage path="/kenya-electricity-tariffs" eyebrow="Kenya electricity tariffs" seoTitle={title} description={description}
    title="KPLC tariffs, laid out for solar and EV decisions."
    intro="Solar savings and EV charging costs in Kenya depend on your Kenya Power tariff class, time-of-use windows, demand charges and monthly levies. These are the reviewed tariff profiles StimaPulse uses in its calculations, with their sources."
    faqs={faqs}
    childrenFirst
    sections={[
      { kicker: "Classes", title: "Find your customer class", text: "Domestic (DC), small commercial (SC), commercial and industrial (CI1 at 415 V, CI2 at 11 kV, CI3 at 33 kV) and e-mobility customers are billed differently. Your class is printed on your KPLC bill." },
      { kicker: "Time of use", title: "Peak and off-peak hours", text: "Time-of-use classes pay less at night. Shifting EV charging, pumping or battery charging into off-peak hours can cut costs without new generation.", href: "/ev-charging", linkLabel: "EV charging planning" },
      { kicker: "Demand", title: "Demand charges matter for CI customers", text: "CI customers pay for maximum demand every month. Batteries and load management can reduce peaks; solar alone may not.", href: "/battery-storage", linkLabel: "Battery storage guide" },
      { kicker: "Solar value", title: "Your tariff sets solar savings", text: "Each kWh of solar replaces the rate you would otherwise pay at that hour, so the same system saves different amounts for different classes.", href: "/commercial-solar", linkLabel: "Commercial solar guide" },
    ]}>
    <section className={`${styles.tariffPulse} shell`} aria-label="Key Kenya tariff and fuel benchmarks">
      <KpiGrid>
        <KpiTile
          tone="brand"
          label={scProfile.customerClass}
          value={`${kes(scAllIn)}/kWh`}
          detail={`Est. all-in rate (base ${kes(scBands[0].price)}/kWh)`}
        />
        <KpiTile
          tone="dark"
          label={ciProfile.customerClass}
          value={`${kes(ciAllIn)}/kWh`}
          detail={ciProfile.structure.demandChargeMinorPerKwMonth
            ? `Plus ${kes(ciProfile.structure.demandChargeMinorPerKwMonth)}/kVA demand`
            : `Base ${kes(ciBands[0].price)}/kWh`}
        />
        <KpiTile
          tone="default"
          label="E-Mobility off-peak"
          value={`${kes(evOffPeakAllIn)}/kWh`}
          detail={`Overnight window (${evOffPeak.ranges})`}
        />
        <KpiTile
          tone="solar"
          label="EPRA Nairobi diesel"
          value={`${kes(fuel.dieselMinor)}/L`}
          detail={`Cycle ${date(fuel.effectiveFrom)} to ${date(fuelEnd)}`}
        />
      </KpiGrid>
    </section>
    <section className={`${styles.tariffs} shell`} aria-labelledby="tariff-table-heading">
      <SectionHeader
        id="tariff-table-heading"
        kicker="KPLC gazetted schedule"
        title="Reviewed KPLC tariff rates"
        subtitle={`Base energy rates per kWh by customer class, with an estimated all-in rate adding the fuel cost charge, statutory levies and 16% VAT at the last review${reviewed ? ` (${date(reviewed)})` : ""}. Always confirm current gazetted surcharges with Kenya Power or EPRA before financial commitments.`}
        action={reviewed ? <Badge variant="brand">Reviewed {date(reviewed)}</Badge> : undefined}
      />
      <DataTableWrap>
        <table className={styles.tariffTable}>
          <thead><tr><th scope="col">Customer class</th><th scope="col">Base energy rate</th><th scope="col">Estimated all-in rate</th><th scope="col">Demand charge</th><th scope="col">Effective / source</th></tr></thead>
          <tbody>{PROFILES.map(profile => { const priced = bands(profile); const surcharges = profile.structure.surcharges; return <tr key={profile.slug}>
            <th scope="row">
              <div className={styles.tariffClassCell}>
                <span>{profile.customerClass}</span>
                {priced.length > 1 && <Badge variant="neutral">Time of use</Badge>}
              </div>
            </th>
            <td>{priced.map(band => <div key={band.price} className={styles.tariffBandRow}><span className={`${styles.nowrap} ${styles.tariffRate}`}>{kes(band.price)}/kWh</span><small className={styles.nowrap}>{band.ranges}</small></div>)}</td>
            <td>{surcharges ? priced.map(band => <div key={band.price} className={styles.tariffBandRow}><span className={`${styles.nowrap} ${styles.tariffRatePrimary}`}>{kes(computeAllInRate(band.price, surcharges))}/kWh</span><small className={styles.nowrap}>{band.ranges}</small></div>) : "Not estimated"}</td>
            <td>{profile.structure.demandChargeMinorPerKwMonth ? <><span className={`${styles.nowrap} ${styles.tariffRate}`}>{kes(profile.structure.demandChargeMinorPerKwMonth)}</span><small>per kVA of maximum demand per month</small></> : "None"}</td>
            <td><span className={styles.nowrap}>From {date(profile.effectiveFrom)}</span><small><a href={profile.sourceUrl} rel="noopener noreferrer" target="_blank">{profile.sourceTitle}</a></small><small>Reviewed {date(profile.lastReviewed)}</small></td>
          </tr>; })}</tbody>
        </table>
      </DataTableWrap>
    </section>
    <section className={`${styles.tariffs} shell`} aria-labelledby="fuel-table-heading">
      <SectionHeader
        id="fuel-table-heading"
        kicker="EPRA monthly pricing cycle"
        title="EPRA pump prices for generator and vehicle comparisons"
        subtitle={`EPRA maximum Nairobi pump prices for ${date(fuel.effectiveFrom)} to ${date(fuelEnd)}, used by StimaPulse for diesel generator and petrol vehicle comparisons. Prices change on the 15th of every month and differ slightly by town.`}
        action={<Badge variant="solar">Effective {date(fuel.effectiveFrom)}</Badge>}
      />
      <DataTableWrap>
        <table className={styles.tariffTable}>
          <thead><tr><th scope="col">Fuel</th><th scope="col">Price per litre</th><th scope="col">Previous cycle</th><th scope="col">Source</th></tr></thead>
          <tbody>{fuelRows.map(row => <tr key={row.label}>
            <th scope="row">{row.label}</th>
            <td><span className={`${styles.nowrap} ${styles.tariffRatePrimary}`}>{kes(row.price)}</span></td>
            <td>{row.previous === null ? "Not reviewed" : <><span className={`${styles.nowrap} ${styles.tariffRate}`}>{kes(row.previous)}</span><small>{change(row.price - row.previous)}</small></>}</td>
            <td><span className={styles.nowrap}>From {date(fuel.effectiveFrom)}</span><small><a href={fuel.sourceUrl} rel="noopener noreferrer" target="_blank">{fuel.sourceTitle}</a></small><small>Reviewed {date(fuel.lastReviewed)}</small></td>
          </tr>)}</tbody>
        </table>
      </DataTableWrap>
    </section>
    <JsonLd data={{ "@type": "Dataset", name: "Reviewed Kenya Power (KPLC) electricity tariffs", description, url: absoluteUrl("/kenya-electricity-tariffs"), spatialCoverage: { "@type": "Place", name: "Kenya" }, license: absoluteUrl("/terms"), ...(reviewed ? { dateModified: reviewed } : {}), creator: { "@type": "Organization", name: "StimaPulse", url: absoluteUrl("/") }, isAccessibleForFree: true, variableMeasured: ["Energy rate (KES/kWh)", "Time-of-use window", "Demand charge (KES/kVA/month)"] }} />
  </GuidePage>;
}
