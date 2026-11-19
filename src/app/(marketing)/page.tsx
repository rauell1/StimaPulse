import type { Metadata } from "next";
import Link from "next/link";
import { solarResourceFor } from "@/domain/solar-resource";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { estimateSolar, kwhFromBill } from "@/features/marketing/solar-estimate";
import { pageMetadata } from "@/features/marketing/metadata";
import { publicCalculatorTariffs } from "@/features/marketing/solar-estimate-rates";
import { JsonLd, faqLd, softwareLd, videoLd, webPageLd } from "@/features/marketing/structured-data";
import { PLANS } from "@/lib/billing/plans";
import styles from "@/features/marketing/home-calm.module.css";

const HOME_TITLE = "StimaPulse | Solar, Battery & EV Planning for Kenyan Businesses";
const HOME_DESCRIPTION = "StimaPulse helps Kenyan businesses estimate solar PV, battery backup, water pumping and EV charging from their KPLC bill, with savings, payback and supplier quote comparisons.";

export const metadata: Metadata = pageMetadata({
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  keywords: ["StimaPulse", "StimaPulse Kenya", "Stima Pulse", "stimapulse.com", "solar for business Kenya", "commercial solar calculator", "solar payback Kenya", "battery backup for business", "KPLC tariffs", "compare solar quotes Kenya", "solar water pumping Kenya", "energy planning Kenya"],
  path: "/",
});

/**
 * The example in the hero: a small business on the commercial time-of-use
 * tariff, used mostly in daylight, keeping 3 kW on for 2 hours in a blackout.
 * The figures are calculated by the same estimate the free calculator runs,
 * never typed in, so the example cannot drift from the product.
 */
const EXAMPLE = { billKes: 60_000, daytimeSharePct: 70, essentialKw: 3, backupHours: 2 };
const EXAMPLE_TARIFF = "kplc-sc3-tou";
const CALCULATOR = "/tools/solar-calculator";

/** The journey in four plain steps, from a first number to supplier quotes. */
const steps = [
  { title: "Estimate from your bill", text: "Enter your monthly KPLC bill and see the solar size, backup battery and monthly saving in about a minute.", cost: "Free, no account." },
  { title: "Design your site", text: "Mark your roof or land on the map and choose how the site uses power. You get the equipment, a budget price in KES and a wiring diagram.", cost: "Free account." },
  { title: "Share a proposal", text: "We work out a full year for your site and turn it into a PDF or Word proposal your board or lender can read.", cost: "Free account." },
  { title: "Compare supplier quotes", text: "Send suppliers one request built from your design, then compare their quotes side by side on the same basis.", cost: "Pro plan." },
] as const;

/**
 * The three kinds of system, in the words a business owner would use. Each
 * offers typical sites to start from, which open the Design studio prefilled.
 */
const sites = [
  {
    title: "Solar on grid power",
    text: "For sites with a KPLC connection that use most of their power in the day: factories, schools, offices and shops.",
    href: "/workspace/studio?new=1&architecture=grid-tied",
    link: "Plan grid solar",
    typical: [{ label: "factory", template: "tea-factory-100kw" }, { label: "school", template: "school-20kw" }],
  },
  {
    title: "Solar with battery backup",
    text: "For sites that must stay on in a blackout, or have no grid at all: clinics, petrol stations, lodges and farms.",
    href: "/workspace/studio?new=1&architecture=hybrid",
    link: "Plan solar and backup",
    typical: [{ label: "clinic", template: "hospital-50kw" }, { label: "petrol station", template: "petrol-station-15kw" }],
  },
  {
    title: "Solar water pumping",
    text: "For boreholes and irrigation: the pump, the panels and the water you can expect each day.",
    href: "/workspace/studio?new=1&mode=water-pumping",
    link: "Plan water pumping",
    typical: [{ label: "borehole", template: "water-pumping-15kw" }],
  },
] as const;

const homeFaqs = [
  {
    question: "What is StimaPulse?",
    answer: "StimaPulse is solar, battery backup, water pumping and EV charging planning software built for businesses, schools, clinics and farms in Kenya. It turns your KPLC electricity bill into system sizing, savings and payback estimates, and lets you compare supplier quotes side by side.",
  },
  {
    question: "Is StimaPulse free to use?",
    answer: `Yes. The public StimaPulse solar calculator requires no account, and the Free workspace plan includes ${PLANS.free.calculationsPerMonth} full saved calculations a month. Pro adds Word and PDF proposals and supplier quote comparisons.`,
  },
  {
    question: "Where does StimaPulse get its Kenya solar and tariff data?",
    answer: "StimaPulse uses reviewed Kenya Power (KPLC) tariff schedules including fuel, forex, levies and VAT, EPRA fuel prices and NASA POWER satellite solar resource data for all 47 Kenyan counties.",
  },
  {
    question: "Does StimaPulse install solar systems?",
    answer: "No. StimaPulse is independent planning and procurement software. Site surveys, electrical protection designs, installation and commissioning are carried out by licensed engineers and installers whom you can compare through StimaPulse.",
  },
] as const;

const whole = (value: number) => Math.round(value).toLocaleString("en-KE");

export default function Home() {
  const { tariffs } = publicCalculatorTariffs();
  const { monthlyPeakSunHours } = solarResourceFor("KE");
  const rates = tariffs.find((tariff) => tariff.slug === EXAMPLE_TARIFF) ?? tariffs[0];
  const example = estimateSolar(
    {
      monthlyKwh: kwhFromBill(EXAMPLE.billKes, rates),
      daytimeSharePct: EXAMPLE.daytimeSharePct,
      essentialKw: EXAMPLE.essentialKw,
      backupHours: EXAMPLE.backupHours,
      evType: "car",
      evCount: 0,
      evDailyKm: 0,
      evChargesInDaytime: true,
      coveragePct: 100,
    },
    rates,
    monthlyPeakSunHours,
  );

  return (
    <PublicShell>
      <div className={styles.page}>
        <section className={styles.hero} aria-labelledby="hero-heading">
          <div>
            <p className={styles.brandTag}>StimaPulse · Energy planning for Kenya</p>
            <h1 id="hero-heading">What would solar save your business?</h1>
            <p id="hero-lede" className={styles.lede}>
              Enter your monthly electricity bill in StimaPulse. In about a minute you see the system you need, what it saves each month and how long it takes to pay back.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primary} href={CALCULATOR}>Try the free calculator</Link>
              <Link className={styles.quiet} href="/workspace/studio">Start a design</Link>
            </div>
            <p className={styles.note}>StimaPulse is free, with no account. Built for Kenyan businesses, schools, clinics and farms.</p>
          </div>

          <figure className={styles.example}>
            <figcaption>
              Example: <strong>a shop paying KES {whole(EXAMPLE.billKes)} a month</strong>
            </figcaption>
            <dl>
              <div>
                <dt>Solar system</dt>
                <dd>{example.pvKwp.toFixed(1)} kWp<small>{example.panelCount} panels, about {whole(example.roofAreaM2)} m² of roof</small></dd>
              </div>
              <div>
                <dt>Battery backup</dt>
                <dd>{example.batteryUsableKwh.toFixed(0)} kWh<small>{EXAMPLE.essentialKw} kW kept on for {EXAMPLE.backupHours} hours</small></dd>
              </div>
              <div data-key="saving">
                <dt>Saves about</dt>
                <dd>KES {whole(example.annualSavingsKes / 12)}<small>a month, on energy charges</small></dd>
              </div>
            </dl>
            <p className={styles.exampleNote}>An estimate from reviewed KPLC tariffs and Kenya&apos;s average sunshine. Yours will differ.</p>
          </figure>
        </section>

        <section className={styles.section} aria-labelledby="steps-heading">
          <h2 id="steps-heading">From your bill to the right supplier</h2>
          <p className={styles.intro}>Four steps in StimaPulse. Each builds on the last, so nothing you enter is lost on the way.</p>
          <ol className={styles.steps}>
            {steps.map((step) => (
              <li key={step.title}>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text} <span>{step.cost}</span></p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.section} aria-labelledby="sites-heading">
          <h2 id="sites-heading">Built for your kind of site</h2>
          <ul className={styles.sites}>
            {sites.map((site) => (
              <li key={site.title}>
                <h3>{site.title}</h3>
                <div>
                  <p>{site.text}</p>
                  <p className={styles.typical}>
                    Or start from a typical{" "}
                    {site.typical.map((item, index) => (
                      <span key={item.template}>
                        {index > 0 ? " or " : ""}
                        <Link href={`/workspace/studio?template=${item.template}`}>{item.label}</Link>
                      </span>
                    ))}
                    .
                  </p>
                </div>
                <Link className={styles.siteLink} href={site.href}>{site.link}</Link>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="film-heading">
          <div className={styles.filmWrap}>
            <div>
              <h2 id="film-heading">See StimaPulse in 37 seconds</h2>
              <p className={styles.intro}>A short StimaPulse walkthrough that follows one electricity bill from the first estimate to comparing supplier quotes.</p>
            </div>
            <video
              className={styles.film}
              controls
              preload="none"
              playsInline
              poster="/visuals/video/stimapulse-film-poster.jpg"
              aria-label="StimaPulse in 37 seconds: from an electricity bill to supplier quotes"
            >
              <source src="/visuals/video/stimapulse-film.webm" type="video/webm" />
              <source src="/visuals/video/stimapulse-film.mp4" type="video/mp4" />
              <track kind="captions" src="/visuals/video/stimapulse-film.en.vtt" srcLang="en" label="English" default />
            </video>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="home-faq-heading">
          <h2 id="home-faq-heading">Questions about StimaPulse</h2>
          <div className={styles.faqList}>
            {homeFaqs.map((faq) => (
              <details key={faq.question}>
                <summary>{faq.question}</summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="final-heading">
          <div>
            <h2 id="final-heading">Start with this month&apos;s bill on StimaPulse</h2>
            <p>
              One minute and no account on StimaPulse. The Free plan saves {PLANS.free.calculationsPerMonth} calculations a month; Pro adds supplier quote comparison and bankable reports.
            </p>
          </div>
          <div className={styles.actions}>
            <Link className={styles.primary} href={CALCULATOR}>Try the free calculator</Link>
            <Link className={styles.quiet} href="/pricing">See pricing</Link>
          </div>
        </section>
      </div>

      <JsonLd
        data={[
          webPageLd({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/", speakableSelectors: ["h1", "#hero-lede"] }),
          softwareLd(),
          videoLd({
            name: "StimaPulse in 37 seconds: from an electricity bill to supplier quotes",
            description: "A short walkthrough showing how StimaPulse turns a KPLC electricity bill into a solar and battery estimate, a site design, a proposal and comparable supplier quotes.",
            contentPath: "/visuals/video/stimapulse-film.mp4",
            thumbnailPath: "/visuals/video/stimapulse-film-poster.jpg",
            uploadDate: "2026-10-27",
            duration: "PT37S",
          }),
          faqLd(homeFaqs),
        ]}
      />
    </PublicShell>
  );
}
