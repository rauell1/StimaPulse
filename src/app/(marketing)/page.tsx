import type { Metadata } from "next";
import Link from "next/link";
import { solarResourceFor } from "@/domain/solar-resource";
import { LogoMark } from "@/features/brand/logo";
import { HomeFilmPlayer } from "@/features/marketing/components/home-film-player";
import { PublicShell } from "@/features/marketing/components/public-shell";
import {
  estimateSolar,
  kwhFromBill,
} from "@/features/marketing/solar-estimate";
import { pageMetadata } from "@/features/marketing/metadata";
import { publicCalculatorTariffs } from "@/features/marketing/solar-estimate-rates";
import {
  JsonLd,
  faqLd,
  softwareLd,
  videoLd,
  webPageLd,
} from "@/features/marketing/structured-data";
import styles from "@/features/marketing/home-calm.module.css";

const HOME_TITLE =
  "StimaPulse | Solar, Battery & EV Planning for Kenyan Businesses";
const HOME_DESCRIPTION =
  "StimaPulse helps Kenyan businesses estimate solar PV, battery backup, water pumping and EV charging from their KPLC bill, with savings, payback and board-ready proposals.";

export const metadata: Metadata = pageMetadata({
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  keywords: [
    "StimaPulse",
    "StimaPulse Kenya",
    "Stima Pulse",
    "stimapulse.com",
    "solar for business Kenya",
    "commercial solar calculator",
    "solar payback Kenya",
    "battery backup for business",
    "KPLC tariffs",
    "solar proposal Kenya",
    "solar water pumping Kenya",
    "energy planning Kenya",
  ],
  path: "/",
});

/**
 * The example in the hero: a small business on the commercial time-of-use
 * tariff, used mostly in daylight, keeping 3 kW on for 2 hours in a blackout.
 * The figures are calculated by the same estimate the free calculator runs,
 * never typed in, so the example cannot drift from the product.
 */
const EXAMPLE = {
  billKes: 60_000,
  daytimeSharePct: 70,
  essentialKw: 3,
  backupHours: 2,
};
const EXAMPLE_TARIFF = "kplc-sc3-tou";
const CALCULATOR = "/tools/solar-calculator";

/** The journey in three plain steps, from a first number to a shareable proposal. */
const steps = [
  {
    title: "Estimate from your bill",
    text: "Enter your monthly KPLC bill for solar size, backup and monthly savings.",
    cost: "Free, no account.",
    href: CALCULATOR,
    link: "Open calculator",
  },
  {
    title: "Design your site",
    text: "Mark your roof or land, pick loads and see equipment with a budget in KES.",
    cost: "Free account.",
    href: "/workspace/studio",
    link: "Open studio",
  },
  {
    title: "Share a proposal",
    text: "Turn a full-year assessment into a web report or a PDF and Word proposal for your board.",
    cost: "Free account.",
    href: "/deliverables",
    link: "See what you get",
  },
] as const;

/**
 * The three kinds of system, in the words a business owner would use. Each
 * offers typical sites to start from, which open the Design studio prefilled.
 */
const sites = [
  {
    label: "Grid-connected",
    title: "Solar on grid power",
    text: "For daytime KPLC sites: factories, schools, offices and shops.",
    href: "/workspace/studio?new=1&architecture=grid-tied",
    link: "Plan grid solar",
    typical: [
      { label: "factory", template: "tea-factory-100kw" },
      { label: "school", template: "school-20kw" },
    ],
  },
  {
    label: "With backup",
    title: "Solar with battery backup",
    text: "For outage protection or off-grid power: clinics, stations, lodges and farms.",
    href: "/workspace/studio?new=1&architecture=hybrid",
    link: "Plan solar and backup",
    typical: [
      { label: "clinic", template: "hospital-50kw" },
      { label: "petrol station", template: "petrol-station-15kw" },
    ],
  },
  {
    label: "Water supply",
    title: "Solar water pumping",
    text: "For boreholes and irrigation: pump sizing, panels and daily water output.",
    href: "/workspace/studio?new=1&mode=water-pumping",
    link: "Plan water pumping",
    typical: [{ label: "borehole", template: "water-pumping-15kw" }],
  },
] as const;

const homeFaqs = [
  {
    question: "What is StimaPulse?",
    answer:
      "StimaPulse is solar, battery backup, water pumping and EV charging planning software built for businesses, schools, clinics and farms in Kenya. It turns your KPLC electricity bill into system sizing, savings, payback estimates and a shareable project proposal.",
  },
  {
    question: "Is StimaPulse free to use?",
    answer: `Yes. Every workspace feature is free, including Word and PDF proposals, custom tariffs, project finance and monitoring. Create an account and start building.`,
  },
  {
    question: "Where does StimaPulse get its Kenya solar and tariff data?",
    answer:
      "StimaPulse uses reviewed Kenya Power (KPLC) tariff schedules including fuel, forex, levies and VAT, EPRA fuel prices and NASA POWER satellite solar resource data for all 47 Kenyan counties.",
  },
  {
    question: "Does StimaPulse install solar systems?",
    answer:
      "No. StimaPulse is independent planning software. Site surveys, electrical protection designs, installation and commissioning are carried out by licensed engineers and installers. StimaPulse gives you a sized design and equipment list to compare their quotes against.",
  },
] as const;

const whole = (value: number) => Math.round(value).toLocaleString("en-KE");

export default function Home() {
  const { tariffs } = publicCalculatorTariffs();
  const { monthlyPeakSunHours } = solarResourceFor("KE");
  const rates =
    tariffs.find((tariff) => tariff.slug === EXAMPLE_TARIFF) ?? tariffs[0];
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
  const monthlySavingLabel = `KES ${whole(example.annualSavingsKes / 12)}`;

  return (
    <PublicShell>
      <div className={styles.homeSurface}>
        <section className={styles.heroBand} aria-labelledby="hero-heading">
          <div className={styles.hero}>
            <div>
              <p className={styles.brandLine}>
                <LogoMark size={16} />
                <span>StimaPulse · Energy planning for Kenya</span>
              </p>
              <h1 id="hero-heading">
                Start with your KPLC bill. Leave with a solar plan.
              </h1>
              <p id="hero-lede" className={styles.lede}>
                See what solar, battery backup and monthly savings could look
                like for your business. Then shape the design yourself and share
                a proposal when you&apos;re ready.
              </p>
              <div className={styles.actions}>
                <Link className={styles.primary} href="/auth/register">
                  Start planning free <span aria-hidden="true">→</span>
                </Link>
                <Link className={styles.quiet} href={CALCULATOR}>
                  Try the calculator first
                </Link>
              </div>
              <p className={styles.trustNote}>
                Every tool is free to use; no payment details needed. Estimates
                use reviewed{" "}
                <Link href="/kenya-electricity-tariffs">KPLC tariffs</Link> and{" "}
                <Link href="/solar">solar data for all 47 counties</Link>.
              </p>
            </div>

            <figure className={styles.example}>
              <div className={styles.exampleHead}>
                <span>A practical example</span>
                <strong>Reviewed KPLC SC3</strong>
              </div>
              <figcaption>
                A shop with a KES {whole(EXAMPLE.billKes)} monthly bill
              </figcaption>
              <dl>
                <div>
                  <dt>Solar system</dt>
                  <dd>
                    {example.pvKwp.toFixed(1)} kWp
                    <small>
                      {example.panelCount} panels, about{" "}
                      {whole(example.roofAreaM2)} m² of roof
                    </small>
                  </dd>
                </div>
                <div>
                  <dt>Battery backup</dt>
                  <dd>
                    {example.batteryUsableKwh.toFixed(0)} kWh
                    <small>
                      {EXAMPLE.essentialKw} kW kept on for {EXAMPLE.backupHours}{" "}
                      hours
                    </small>
                  </dd>
                </div>
                <div data-key="saving">
                  <dt>Could save about</dt>
                  <dd>
                    {monthlySavingLabel}
                    <small>a month on energy charges</small>
                  </dd>
                </div>
              </dl>
              <div className={styles.exampleFoot}>
                <p className={styles.exampleNote}>
                  A starting estimate, based on average sunshine. Your site will
                  differ.
                </p>
                <Link className={styles.exampleLink} href={CALCULATOR}>
                  Try your bill <span aria-hidden="true">→</span>
                </Link>
              </div>
            </figure>
          </div>
        </section>

        <div className={styles.page}>
          <section className={styles.section} aria-labelledby="steps-heading">
            <div className={styles.sectionHead}>
              <div>
                <h2 id="steps-heading" className={styles.sectionHeading}>
                  From your bill to a clear solar plan
                </h2>
                <p className={styles.sectionSub}>
                  Three clear steps. Stop after any step, or carry everything
                  forward.
                </p>
              </div>
              <Link className={styles.headLink} href="/how-it-works">
                How it works <span aria-hidden="true">→</span>
              </Link>
            </div>
            <ol className={styles.steps}>
              {steps.map((step, index) => (
                <li key={step.title}>
                  <div>
                    <div className={styles.stepMeta}>
                      <span className={styles.stepNum} aria-hidden="true">
                        0{index + 1}
                      </span>
                      <span className={styles.stepCost}>
                        {step.cost.replace(/\.$/, "")}
                      </span>
                    </div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                  <Link className={styles.stepLink} href={step.href}>
                    {step.link} <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          <section className={styles.section} aria-labelledby="sites-heading">
            <div className={styles.sectionHead}>
              <div>
                <h2 id="sites-heading" className={styles.sectionHeading}>
                  Built for your kind of site
                </h2>
                <p className={styles.sectionSub}>
                  Start from how your site uses power, or open a prefilled
                  template with a free account.
                </p>
              </div>
              <Link className={styles.headLink} href="/solutions">
                Explore solutions <span aria-hidden="true">→</span>
              </Link>
            </div>
            <ul className={styles.sites}>
              {sites.map((site) => (
                <li key={site.title}>
                  <div>
                    <span className={styles.siteLabel}>{site.label}</span>
                    <h3>{site.title}</h3>
                    <p>{site.text}</p>
                    <p className={styles.typical}>
                      Or start from a typical{" "}
                      {site.typical.map((item, index) => (
                        <span key={item.template}>
                          {index > 0 ? " or " : ""}
                          <Link
                            href={`/workspace/studio?template=${item.template}`}
                          >
                            {item.label}
                          </Link>
                        </span>
                      ))}
                      .
                    </p>
                  </div>
                  <Link className={styles.siteLink} href={site.href}>
                    {site.link} <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.section} aria-labelledby="film-heading">
            <div className={styles.mediaFaq}>
              <div>
                <h2 id="film-heading" className={styles.sectionHeading}>
                  See StimaPulse in 37 seconds
                </h2>
                <p className={styles.filmSub}>
                  Follow one electricity bill from first estimate to a shareable
                  proposal.
                </p>
                <HomeFilmPlayer
                  summary={`KES ${whole(EXAMPLE.billKes)}/mo bill -> ${example.pvKwp.toFixed(1)} kWp, saving ${monthlySavingLabel}/mo`}
                />
              </div>

              <div>
                <h2 id="home-faq-heading" className={styles.sectionHeading}>
                  Questions about StimaPulse
                </h2>
                <div className={styles.faqList}>
                  {homeFaqs.map((faq) => (
                    <details key={faq.question}>
                      <summary>{faq.question}</summary>
                      <p>{faq.answer}</p>
                    </details>
                  ))}
                </div>
                <div className={styles.faqLinks}>
                  <Link className={styles.headLink} href="/guides">
                    Guides
                  </Link>
                  <Link className={styles.headLink} href="/methodology">
                    Methodology
                  </Link>
                  <Link className={styles.headLink} href="/pricing">
                    Pricing
                  </Link>
                </div>
              </div>
            </div>
          </section>

          <section className={styles.closing} aria-labelledby="final-heading">
            <div>
              <h2 id="final-heading" className={styles.sectionHeading}>
                Whenever you&apos;re ready, start with your bill.
              </h2>
              <p>
                Your free account includes the full workspace, including
                designs, analysis, proposals and more. Take it one step at a
                time.
              </p>
            </div>
            <div className={styles.actions}>
              <Link className={styles.primary} href="/auth/register">
                Create your free account <span aria-hidden="true">→</span>
              </Link>
              <Link className={styles.quiet} href={CALCULATOR}>
                Try the calculator first
              </Link>
            </div>
          </section>
        </div>
      </div>

      <JsonLd
        data={[
          webPageLd({
            title: HOME_TITLE,
            description: HOME_DESCRIPTION,
            path: "/",
            speakableSelectors: ["h1", "#hero-lede"],
          }),
          softwareLd(),
          videoLd({
            name: "StimaPulse in 37 seconds: from an electricity bill to a solar proposal",
            description:
              "A short walkthrough showing how StimaPulse turns a KPLC electricity bill into a solar and battery estimate, a site design and a shareable proposal.",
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
