import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { solarResourceFor } from "@/domain/solar-resource";
import { HeroShowcase } from "@/features/marketing/components/hero-showcase";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { SolarCalculator } from "@/features/marketing/components/solar-calculator";
import { pageMetadata } from "@/features/marketing/metadata";
import { BUSINESS_TYPES, PRO_PRICE_KES } from "@/features/marketing/offer";
import { publicCalculatorTariffs } from "@/features/marketing/solar-estimate-rates";
import { JsonLd, softwareLd } from "@/features/marketing/structured-data";
import { PLANS } from "@/lib/billing/plans";
import styles from "@/features/marketing/home.module.css";

export const metadata: Metadata = pageMetadata({
  title: "StimaPulse | Solar and backup power decisions for Kenyan businesses",
  description: "Find out what solar, batteries and EV charging would cost your business, what you would save and how long it takes to pay back. Free calculator using reviewed KPLC tariffs, then a full plan and supplier quote comparison.",
  keywords: ["solar for business Kenya", "commercial solar calculator", "solar payback Kenya", "battery backup for business", "KPLC tariffs", "compare solar quotes Kenya", "energy planning Kenya"],
  path: "/",
});

/** A typical small-to-medium business starting point: a commercial time-of-use bill used mostly in daylight. */
const BUSINESS_START = { bill: "60000", daytimeShare: 70, essentialKw: "3", backupHours: "2" };
const BUSINESS_TARIFF = "kplc-sc3-tou";

const steps = [
  {
    title: "Quick estimate",
    tag: "Free, no account",
    text: "Enter your monthly KPLC bill. See the solar size, battery for backup, monthly savings and payback in about a minute.",
    points: ["Answer in about a minute", "Uses reviewed KPLC tariffs", "No sign up needed"],
    image: "/visuals/steps/estimate.jpg",
    imageAlt: "Calculator estimate: a 16.74 kWp solar array, 15 kW hybrid inverter, 6 kWh usable battery and about KES 49,900 a month in savings",
    href: "#estimate",
    link: "Try the calculator",
  },
  {
    title: "Quick quote",
    tag: "Free account",
    text: "Tell us how much power you need and how many hours of backup. See the exact equipment, a parts list and a budget price on one screen.",
    points: ["Exact equipment and parts list", "Budget price in KES, including VAT", "The checks your installer will make"],
    image: "/visuals/steps/plan.jpg",
    imageAlt: "Workspace suggested system: about 10.5 kW of solar, a 13.8 kWh battery and a budget price, with equipment checks for the installer",
    href: "/workspace/quick-sizing",
    link: "Get a quick quote",
  },
  {
    title: "Full assessment",
    tag: "Free account, supplier quotes on Pro",
    text: "Add your real bills or meter readings, tariff and outages. We work it out hour by hour for a full year and save every version as a report you can share.",
    points: ["Worked out hour by hour for your site", "A report for your team, board or lender", "Send suppliers a secure link and compare quotes (Pro)"],
    image: "/visuals/steps/quotes.jpg",
    imageAlt: "A draft supplier quote request for a cold store solar and battery system, with a secure link to invite a supplier",
    href: "/workspace/plan",
    link: "Start a full assessment",
  },
] as const;

const questions = [
  { q: "Will solar pay for itself?", a: "Payback for most daytime businesses, and what makes it longer or shorter.", href: "/articles/solar-payback-period-kenya" },
  { q: "How do we keep running in outages?", a: "Sizing battery backup for the equipment that cannot stop.", href: "/articles/battery-backup-kplc-outages" },
  { q: "Can we cut the generator fuel bill?", a: "What a solar and battery hybrid does to diesel costs.", href: "/articles/diesel-generator-vs-solar-hybrid" },
  { q: "Why is our KPLC bill so high?", a: "Reading the bill, demand charges and time-of-use rates.", href: "/articles/how-to-read-kplc-bill" },
  { q: "Which supplier quote is right?", a: "Comparing quotes on cost per kWh, equipment and warranties.", href: "/articles/compare-solar-quotes-kenya" },
  { q: "Should we pay cash, borrow or lease?", a: "Cash, loans and power purchase agreements compared.", href: "/articles/solar-financing-cash-loan-ppa-kenya" },
] as const;

const reasons = [
  ["Plain answers first", "Cost, savings and payback in shillings come first. The engineering detail is there when you or your engineer want it."],
  ["Kenyan numbers, kept current", "Reviewed KPLC tariffs, EPRA fuel prices and solar data for all 47 counties, updated as they change."],
  ["Nothing hidden", "Every result shows the assumptions behind it, and says clearly what still needs a site survey or a qualified engineer."],
  ["One basis for every supplier", "Suppliers quote against the same requirements, so you compare value instead of guessing what each quote includes."],
] as const;

export default function Home() {
  const { tariffs } = publicCalculatorTariffs();
  const { monthlyPeakSunHours } = solarResourceFor("KE");
  return <PublicShell>
    <section className={`${styles.hero} shell`}>
      <div>
        <p className="eyebrow"><span /> Solar, backup power and EV charging for businesses</p>
        <h1>Energy decisions, <em>made simple.</em></h1>
        <p className={styles.lede}>From satellite rooftop layout to bankable commercial proposals. StimaPulse turns your site and electricity bill into a clear answer: exact equipment sizing, what it costs from Kenyan distributors, what you save and how long it takes to pay back.</p>
        <div className={styles.actions}>
          <Link className="primary-button" href="#estimate">Try the free calculator <span aria-hidden="true">→</span></Link>
          <Link className={styles.secondary} href="/workspace/studio">Explore Design Studio</Link>
        </div>
        <ul className={styles.reassure}><li>Free, no sign-up</li><li>Reviewed KPLC tariffs</li><li>Kenya equipment catalogue</li><li>Results in a minute</li></ul>
      </div>
      <HeroShowcase />
    </section>

    <nav className={`${styles.audience} shell`} aria-label="Solutions by business type">
      <span>Built for</span>
      {BUSINESS_TYPES.map(type => <Link key={type.href} href={type.href}>{type.label}</Link>)}
    </nav>

    <section className={`${styles.section} shell`} aria-labelledby="templates-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> 1-Click Industry Templates</p>
        <h2 id="templates-heading">Pre-configured for East African commercial realities.</h2>
        <p>Start from tested industry load shapes, backup reserve targets, and KPLC tariff profiles.</p>
      </div>
      <div className={styles.whyGrid}>
        <article>
          <h3>Healthcare & Hospitals</h3>
          <p>24/7 cold-chain vaccine storage, daytime surgical suites, and 6-hour battery backup with seamless diesel generator transition.</p>
        </article>
        <article>
          <h3>Tea & Processing Factories</h3>
          <p>Heavy motor loads and boiler auxiliaries peak-shaved against KPLC evening Time-of-Use tariffs to slash maximum demand charges.</p>
        </article>
        <article>
          <h3>Schools & Campuses</h3>
          <p>Daytime classroom energy demand matched to rooftop solar hours with pure grid-tied savings and zero battery expenditure.</p>
        </article>
        <article>
          <h3>Petrol Stations & Marts</h3>
          <p>24-hour canopy lighting, refrigeration, and EV charging with automatic load priority during grid blackouts.</p>
        </article>
      </div>
    </section>

    <div id="estimate" className={`${styles.estimateHead} shell`}>
      <div className={styles.head}>
        <p className="eyebrow"><span /> Free calculator</p>
        <h2>Try it with your own bill.</h2>
        <p>It starts with a typical business on the small commercial tariff. Change the bill, tariff and daytime use to match yours.</p>
      </div>
    </div>
    <SolarCalculator tariffs={tariffs} defaultTariff={BUSINESS_TARIFF} monthlyPeakSunHours={monthlyPeakSunHours} heading="Your business estimate" start={BUSINESS_START} />

    <section className={`${styles.section} ${styles.afterCalculator} shell`} aria-labelledby="steps-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> Choose how deep to go</p>
        <h2 id="steps-heading">Start simple. Go deeper when you are ready.</h2>
        <p>Begin with a free estimate. Move on to a quick quote or a full assessment only when you need more.</p>
      </div>
      <ol className={styles.steps}>
        {steps.map((step, index) => <li key={step.title}>
          <span className={styles.stepNum} aria-hidden="true">{index + 1}</span>
          <span className={styles.tag}>{step.tag}</span>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
          {"points" in step && <ul>{step.points.map(point => <li key={point}>{point}</li>)}</ul>}
          {"image" in step && (
            <div className={styles.stepImageWrapper}>
              <Image src={step.image} alt={step.imageAlt} width={880} height={550} sizes="(max-width: 620px) calc(100vw - 80px), 400px" loading="eager" />
            </div>
          )}
          <Link className={styles.stepLink} href={step.href}>{step.link} <span aria-hidden="true">→</span></Link>
        </li>)}
      </ol>
    </section>

    <section className={`${styles.section} shell`} aria-labelledby="questions-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> Questions businesses ask</p>
        <h2 id="questions-heading">Get a straight answer before you spend.</h2>
        <p>Short, worked guides on the decisions Kenyan businesses face, using the same numbers as the calculator.</p>
      </div>
      <ul className={styles.questions}>
        {questions.map(item => <li key={item.href}><Link href={item.href}><strong>{item.q}</strong><span>{item.a}</span><em>Read the guide →</em></Link></li>)}
      </ul>
      <Link className={styles.more} href="/solutions">See guidance for your type of business <span aria-hidden="true">→</span></Link>
    </section>

    <section className={`${styles.why} shell`} aria-labelledby="why-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> Why StimaPulse</p>
        <h2 id="why-heading">Clear thinking, before money changes hands.</h2>
        <p>Energy is a big purchase for most businesses. StimaPulse keeps the decision simple without hiding what it rests on.</p>
      </div>
      <div className={styles.whyGrid}>
        {reasons.map(([title, text]) => <article key={title}><h3>{title}</h3><p>{text}</p></article>)}
      </div>
    </section>

    <section className={`${styles.pricingTeaser} shell`} aria-label="Pricing">
      <p><strong>Start free.</strong> The calculator needs no account and the Free plan includes {PLANS.free.calculationsPerMonth} saved calculations a month. Pro adds supplier quotes and Word and PDF reports for KES {PRO_PRICE_KES} a month while StimaPulse is in testing.</p>
      <Link className={styles.more} href="/pricing">See pricing <span aria-hidden="true">→</span></Link>
    </section>

    <section className={`${styles.final} theme-light shell`} aria-labelledby="final-heading">
      <div>
        <h2 id="final-heading">Start with this month&apos;s bill.</h2>
        <p>One minute, no account, and you will know whether solar and backup are worth a closer look.</p>
      </div>
      <div className={styles.finalActions}>
        <Link className={styles.darkButton} href="#estimate">Try the free calculator <span aria-hidden="true">→</span></Link>
        <Link className={styles.secondary} href="/contact">Talk to us</Link>
      </div>
    </section>
    <JsonLd data={softwareLd()} />
  </PublicShell>;
}
