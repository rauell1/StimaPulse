import type { Metadata } from "next";
import Link from "next/link";
import { latestFuelPrices } from "@/domain/fuel-prices";
import { solarResourceFor } from "@/domain/solar-resource";
import { APPROVED_REGIONAL_TARIFFS } from "@/domain/tariffs";
import { LogoMark } from "@/features/brand/logo";
import { formatArticleDate } from "@/features/marketing/articles";
import { HomeFilmPlayer } from "@/features/marketing/components/home-film-player";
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
    text: "Turn a full-year assessment into a PDF or Word proposal for your board.",
    cost: "Free account.",
    href: "/deliverables",
    link: "See what you get",
  },
  {
    title: "Compare supplier quotes",
    text: "Send one request from your design and compare their quotes side by side.",
    cost: "Pro plan.",
    href: "/pricing",
    link: "See Pro features",
  },
] as const;

/**
 * The three kinds of system, in the words a business owner would use. Each
 * offers typical sites to start from, which open the Design studio prefilled.
 */
const sites = [
  {
    id: "grid",
    title: "Solar on grid power",
    text: "For daytime KPLC sites: factories, schools, offices and shops.",
    href: "/workspace/studio?new=1&architecture=grid-tied",
    link: "Plan grid solar",
    typical: [{ label: "factory", template: "tea-factory-100kw" }, { label: "school", template: "school-20kw" }],
  },
  {
    id: "hybrid",
    title: "Solar with battery backup",
    text: "For outage protection or off-grid power: clinics, stations, lodges and farms.",
    href: "/workspace/studio?new=1&architecture=hybrid",
    link: "Plan solar and backup",
    typical: [{ label: "clinic", template: "hospital-50kw" }, { label: "petrol station", template: "petrol-station-15kw" }],
  },
  {
    id: "pumping",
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
  const tariffReviewed = APPROVED_REGIONAL_TARIFFS.map((profile) => profile.lastReviewed).sort().at(-1);
  const fuelCycle = latestFuelPrices();
  const monthlySavingLabel = `KES ${whole(example.annualSavingsKes / 12)}`;

  return (
    <PublicShell>
      <section className={styles.heroBand} aria-labelledby="hero-heading">
        <div className={styles.hero}>
          <div>
            <p className={styles.brandBadge}>
              <LogoMark size={16} />
              <span>StimaPulse · Kenya energy planning</span>
            </p>
            <h1 id="hero-heading">What would solar save your business?</h1>
            <p id="hero-lede" className={styles.lede}>
              Enter your monthly KPLC bill in StimaPulse. In about a minute you see the system you need, monthly savings and payback.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primary} href={CALCULATOR}>Try the free calculator <span aria-hidden="true">→</span></Link>
              <Link className={styles.quiet} href="/workspace/studio">Start a design</Link>
            </div>
            <ul className={styles.proof}>
              <li>Free, no account</li>
              <li>Reviewed KPLC tariffs</li>
              <li>All 47 Kenyan counties</li>
            </ul>
          </div>

          <figure className={styles.example}>
            <div className={styles.exampleHead}>
              <span>Sample estimate</span>
              <strong>Reviewed KPLC SC3</strong>
            </div>
            <div className={styles.exampleBody}>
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
                  <dd>{monthlySavingLabel}<small>a month, on energy charges</small></dd>
                </div>
              </dl>
              <form action={CALCULATOR} method="get" className={styles.quickBill}>
                <label htmlFor="hero-bill" className="sr-only">Your monthly KPLC bill in KES</label>
                <input
                  id="hero-bill"
                  name="bill"
                  type="number"
                  min={500}
                  max={50000000}
                  step={500}
                  inputMode="numeric"
                  placeholder="Your monthly bill in KES (e.g. 60000)"
                />
                <button type="submit">Estimate <span aria-hidden="true">→</span></button>
              </form>
              <p className={styles.exampleNote}>Calculated with Kenya&apos;s average sunshine. Yours will differ.</p>
            </div>
          </figure>
        </div>
      </section>

      <div className={styles.provenanceBar}>
        <ul className={styles.provenance} aria-label="Verified Kenyan data sources">
          <li>
            <strong>KPLC tariffs</strong>
            <span>
              DC, SC, CI1 to CI5 &amp; EV{tariffReviewed ? ` · Reviewed ${formatArticleDate(tariffReviewed)}` : ""} ·{" "}
              <Link href="/kenya-electricity-tariffs">Rates</Link>
            </span>
          </li>
          <li>
            <strong>NASA POWER irradiance</strong>
            <span>
              30-year monthly solar data · <Link href="/solar">All 47 counties</Link>
            </span>
          </li>
          <li>
            <strong>EPRA fuel cycle</strong>
            <span>
              Diesel KES {(fuelCycle.dieselMinor / 100).toFixed(2)}/L · From {formatArticleDate(fuelCycle.effectiveFrom)}
            </span>
          </li>
          <li>
            <strong>Transparent assumptions</strong>
            <span>
              Equipment checks &amp; limits shown · <Link href="/methodology">Methodology</Link>
            </span>
          </li>
        </ul>
      </div>

      <div className={styles.page}>
        <section className={styles.section} aria-labelledby="steps-heading">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="steps-heading" className={styles.sectionHeading}>From your bill to the right supplier</h2>
              <p className={styles.sectionSub}>Four clear steps. Stop after any step, or carry everything forward.</p>
            </div>
            <Link className={styles.headLink} href="/how-it-works">How it works <span aria-hidden="true">→</span></Link>
          </div>
          <ol className={styles.steps}>
            {steps.map((step, index) => (
              <li key={step.title}>
                <div>
                  <div className={styles.stepTop}>
                    <span className={styles.stepNum} aria-hidden="true">{index + 1}</span>
                    <span className={styles.stepCost}>{step.cost.replace(/\.$/, "")}</span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
                <Link className={styles.stepLink} href={step.href}>{step.link} <span aria-hidden="true">→</span></Link>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.section} aria-labelledby="sites-heading">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="sites-heading" className={styles.sectionHeading}>Built for your kind of site</h2>
              <p className={styles.sectionSub}>Start from how your site uses power, or open a prefilled Kenyan business template.</p>
            </div>
            <Link className={styles.headLink} href="/solutions">Explore solutions <span aria-hidden="true">→</span></Link>
          </div>
          <ul className={styles.sites}>
            {sites.map((site) => (
              <li key={site.title} data-kind={site.id}>
                <div>
                  <span className={styles.siteIcon} aria-hidden="true">
                    {site.id === "grid" && (
                      <svg viewBox="0 0 24 24">
                        <circle cx="12" cy="12" r="4" />
                        <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
                      </svg>
                    )}
                    {site.id === "hybrid" && (
                      <svg viewBox="0 0 24 24">
                        <rect x="2" y="7" width="16" height="10" rx="2" />
                        <path d="M22 10v4M7 10v4M13 10v4" />
                      </svg>
                    )}
                    {site.id === "pumping" && (
                      <svg viewBox="0 0 24 24">
                        <path d="M12 3s-5.5 6.2-5.5 10a5.5 5.5 0 0 0 11 0C17.5 9.2 12 3 12 3z" />
                        <path d="M5 21h14" />
                      </svg>
                    )}
                  </span>
                  <h3>{site.title}</h3>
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
                <div className={styles.siteFoot}>
                  <Link className={styles.siteLink} href={site.href}>{site.link} <span aria-hidden="true">→</span></Link>
                  <span className={styles.accountCue}>Free account</span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="film-heading">
          <div className={styles.mediaFaq}>
            <div className={styles.filmCard}>
              <h2 id="film-heading" className={styles.sectionHeading}>See StimaPulse in 37 seconds</h2>
              <p>Follow one electricity bill from first estimate to comparing supplier quotes.</p>
              <HomeFilmPlayer
                billLabel={`Bill: KES ${whole(EXAMPLE.billKes)}/mo`}
                pvLabel={`${example.pvKwp.toFixed(1)} kWp`}
                batteryLabel={`${example.batteryUsableKwh.toFixed(0)} kWh`}
                savingsLabel={monthlySavingLabel}
              />
            </div>

            <div>
              <h2 id="home-faq-heading" className={styles.sectionHeading}>Questions about StimaPulse</h2>
              <div className={styles.faqList}>
                {homeFaqs.map((faq, index) => (
                  <details key={faq.question} open={index === 0}>
                    <summary>{faq.question}</summary>
                    <p>{faq.answer}</p>
                  </details>
                ))}
              </div>
              <div className={styles.faqLinks}>
                <Link className={styles.headLink} href="/guides">Guides</Link>
                <Link className={styles.headLink} href="/methodology">Methodology</Link>
                <Link className={styles.headLink} href="/pricing">Pricing</Link>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="final-heading">
          <div>
            <h2 id="final-heading" className={styles.sectionHeading}>Start with this month&apos;s bill on StimaPulse</h2>
            <p>
              One minute and no account. Free saves {PLANS.free.calculationsPerMonth} calculations a month; Pro adds supplier quote comparisons and bankable reports.
            </p>
          </div>
          <div className={styles.actions}>
            <Link className={styles.primary} href={CALCULATOR}>Try the free calculator <span aria-hidden="true">→</span></Link>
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
