import type { Metadata } from "next";
import { EPRA_KPLC_DC2, APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_EMOBILITY_TOU } from "@/domain/tariffs";
import { solarResourceFor } from "@/domain/solar-resource";
import { GuidePage, type Faq } from "@/features/marketing/components/guide-page";
import { SolarCalculator } from "@/features/marketing/components/solar-calculator";
import { pageMetadata } from "@/features/marketing/metadata";
import { tariffRates } from "@/features/marketing/solar-estimate-rates";
import { JsonLd, absoluteUrl } from "@/features/marketing/structured-data";

const title = "Solar calculator Kenya: panels, battery, EV charging and savings";
const description = "Free solar calculator for Kenya. Enter your KPLC bill to estimate solar panel size, inverter, battery backup, EV charging needs, monthly savings and payback using reviewed KPLC tariffs.";

export const metadata: Metadata = pageMetadata({
  title, description, path: "/tools/solar-calculator",
  keywords: ["solar calculator Kenya", "solar panel calculator", "how many solar panels do I need", "solar battery calculator", "solar savings calculator Kenya", "KPLC bill solar calculator", "EV charging solar calculator", "solar payback calculator", "inverter size calculator", "solar system cost Kenya"],
});

const faqs: Faq[] = [
  { question: "How many solar panels do I need for my house in Kenya?", answer: "Divide the energy you want solar to supply each day by Kenya's average peak sun hours (about 4.9) and a performance ratio of about 0.78. A home using 300 kWh a month with half of it in daylight needs about 1.3 kWp for daytime use, which rounds up to three 620 W panels. Adding a battery to carry solar into the evening increases the array." },
  { question: "How much can solar save on my KPLC bill?", answer: "Each kWh of solar you use on site replaces a kWh you would otherwise buy at your all-in tariff rate, including fuel cost charge, levies and VAT. Savings depend most on how much of your use happens during daylight. Fixed and demand charges are not reduced by solar alone." },
  { question: "What size battery do I need for backup?", answer: "Multiply the essential load you want to keep running during an outage by the backup hours. Two kilowatts of lights, sockets and a fridge for four hours needs about 8 kWh of usable storage, or about 9 kWh nominal lithium iron phosphate at 90% depth of discharge." },
  { question: "How much solar does an electric car or boda boda need?", answer: "A typical electric car uses about 16 kWh per 100 km and an electric motorcycle about 4 kWh per 100 km. A car driven 50 km a day needs about 9 kWh of charging a day including losses, roughly 2.3 kWp of solar if it charges during the day." },
  { question: "How accurate is this calculator?", answer: "It is a first-look estimate using Kenya's monthly solar resource and reviewed KPLC energy rates. A detailed StimaPulse plan uses your interval or bill data, hourly solar and weather, real equipment from a governed catalog, cable sizing and supplier prices, and a licensed engineer must verify the final design." },
];

export default function SolarCalculatorPage() {
  const tariffs = [...APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_EMOBILITY_TOU].map(tariffRates);
  const { monthlyPeakSunHours } = solarResourceFor("KE");
  return <GuidePage path="/tools/solar-calculator" eyebrow="Solar calculator" seoTitle={title} description={description}
    title="How much solar do you need? Find out in a minute."
    intro="Enter your KPLC bill, how much you use during daylight, the backup you want and any electric vehicles you charge. The calculator sizes the solar array, inverter and battery, and estimates savings against reviewed Kenya Power tariffs."
    faqs={faqs}
    sections={[
      { kicker: "Solar", title: "Array size from daylight use", text: "Solar is sized to the energy you can use while the sun is up, plus what a battery carries into the evening, using Kenya's monthly peak sun hours.", href: "/solar-sizing", linkLabel: "How solar sizing works" },
      { kicker: "Battery", title: "Backup from essential load", text: "Usable battery capacity is your essential load multiplied by the hours of backup you need, converted to a nominal lithium bank.", href: "/battery-storage", linkLabel: "Battery storage guide" },
      { kicker: "EV", title: "Charging energy per vehicle", text: "Daily distance and typical consumption for cars, motorcycles, vans and buses give the charging energy, including charger losses.", href: "/ev-charging", linkLabel: "EV charging planning" },
      { kicker: "Tariff", title: "Savings at your real rate", text: "Savings use the all-in KPLC rate for your class, including fuel cost charge, levies and VAT, split by time of use where it applies.", href: "/kenya-electricity-tariffs", linkLabel: "Kenya electricity tariffs" },
    ]}>
    <SolarCalculator tariffs={tariffs} defaultTariff={EPRA_KPLC_DC2.slug} monthlyPeakSunHours={monthlyPeakSunHours} />
    <JsonLd data={{ "@type": "WebApplication", name: "StimaPulse solar calculator", url: absoluteUrl("/tools/solar-calculator"), description, applicationCategory: "UtilitiesApplication", operatingSystem: "Any", browserRequirements: "Requires JavaScript", isAccessibleForFree: true, offers: { "@type": "Offer", price: 0, priceCurrency: "KES" }, areaServed: { "@type": "Country", name: "Kenya" }, publisher: { "@type": "Organization", name: "StimaPulse", url: absoluteUrl("/") } }} />
  </GuidePage>;
}
