import type { Metadata } from "next";
import Link from "next/link";
import { solarResourceFor } from "@/domain/solar-resource";
import { HeroShowcase } from "@/features/marketing/components/hero-showcase";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { SolarCalculator } from "@/features/marketing/components/solar-calculator";
import { pageMetadata } from "@/features/marketing/metadata";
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

/** The journey in four plain steps, from a first number to supplier quotes. */
const steps = [
  {
    title: "Estimate from your bill",
    tag: "Free, no account",
    text: "Enter your monthly KPLC bill. See the solar size, battery for backup, monthly savings and payback in about a minute.",
    points: ["Answer in about a minute", "Uses reviewed KPLC tariffs", "No sign up needed"],
    href: "#estimate",
    link: "Try the calculator",
  },
  {
    title: "Design your site",
    tag: "Free account",
    text: "Draw the roof or land on the map, pick how the site uses power, and see the system, savings and wiring diagram step by step.",
    points: ["Satellite map of your site", "Sunshine for all 47 counties", "Exact equipment and budget price in KES"],
    href: "/workspace/studio",
    link: "Start a design",
  },
  {
    title: "Final results and proposal",
    tag: "Free account",
    text: "Confirm your electricity price and we work out a full year for your site. Share the result as a proposal your board or lender can read.",
    points: ["A full year worked out for your site", "PDF and Word proposal in your brand", "Every version saved"],
    href: "/workspace/projects",
    link: "See your projects",
  },
  {
    title: "Compare supplier quotes",
    tag: "Pro",
    text: "Send suppliers one secure request built from your design, then compare their quotes side by side on the same basis.",
    points: ["One equipment list for every supplier", "Quotes compared on cost per kWh", "Send suppliers a secure link and compare quotes (Pro)"],
    href: "/pricing",
    link: "See plans",
  },
] as const;

/** Starting points that open the Design studio already set up for the business. */
const industries = [
  { title: "Clinics and hospitals", text: "Cold-chain storage and theatre loads around the clock, with hours of battery backup and a smooth hand-over to the generator.", template: "hospital-50kw" },
  { title: "Factories and processing", text: "Heavy motor loads moved off the expensive evening hours to cut demand charges.", template: "tea-factory-100kw" },
  { title: "Schools and campuses", text: "Daytime classrooms matched to rooftop solar hours, for savings without a large battery.", template: "school-20kw" },
  { title: "Petrol stations and shops", text: "Lighting, refrigeration and EV charging that stay on through grid outages.", template: "petrol-station-15kw" },
] as const;

const questions = [
  { q: "Will solar pay for itself?", a: "Payback for most daytime businesses, and what makes it longer or shorter.", href: "/articles/solar-payback-period-kenya" },
  { q: "Can we cut the generator fuel bill?", a: "What a solar and battery hybrid does to diesel costs during grid outages.", href: "/articles/diesel-generator-vs-solar-hybrid" },
  { q: "Which supplier quote is right?", a: "Comparing quotes on cost per kWh, tier-1 equipment and warranties.", href: "/articles/compare-solar-quotes-kenya" },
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
        <p className="eyebrow"><span /> Solar, backup power and EV charging for Kenyan businesses</p>
        <h1>Energy decisions, <em>made simple.</em></h1>
        <p className={styles.lede}>Find out what solar and a battery would cost your business, what you would save, and how to compare supplier quotes fairly. Start with your electricity bill; no engineering knowledge needed.</p>
        <div className={styles.actions}>
          <Link className="primary-button" href="#estimate">Try the free calculator <span aria-hidden="true">→</span></Link>
          <Link className={styles.secondary} href="/workspace/studio">Start a design</Link>
        </div>
        <ul className={styles.reassure}><li>Free, no sign-up</li><li>Reviewed KPLC tariffs</li><li>Kenya equipment catalogue</li><li>Results in a minute</li></ul>
      </div>
      <HeroShowcase />
    </section>

    <section className={`${styles.section} shell`} aria-labelledby="steps-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> How it works</p>
        <h2 id="steps-heading">From your bill to the right supplier, in four steps.</h2>
        <p>Start with a free estimate. Each step builds on the last, so nothing you enter is lost on the way.</p>
      </div>
      <ol className={`${styles.steps} ${styles.journey}`}>
        {steps.map((step, index) => <li key={step.title}>
          <span className={styles.stepNum} aria-hidden="true">{index + 1}</span>
          <span className={styles.tag}>{step.tag}</span>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
          <ul>{step.points.map(point => <li key={point}>{point}</li>)}</ul>
          <Link className={styles.stepLink} href={step.href}>{step.link} <span aria-hidden="true">→</span></Link>
        </li>)}
      </ol>
    </section>

    <div id="estimate" className={`${styles.estimateHead} shell`}>
      <div className={styles.head}>
        <p className="eyebrow"><span /> Step 1: free calculator</p>
        <h2>Try it with your own bill.</h2>
        <p>It starts with a typical business on the small commercial tariff. Change the bill, tariff and daytime use to match yours.</p>
      </div>
    </div>
    <SolarCalculator tariffs={tariffs} defaultTariff={BUSINESS_TARIFF} monthlyPeakSunHours={monthlyPeakSunHours} heading="Your business estimate" start={BUSINESS_START} />

    <section className={`${styles.section} ${styles.afterCalculator} shell`} aria-labelledby="industries-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> Built for your kind of site</p>
        <h2 id="industries-heading">Start from a site like yours.</h2>
        <p>Each starting point opens the Design studio with typical power use, backup hours and tariff for that kind of business. Change anything to match your site.</p>
      </div>
      <ul className={styles.industries}>
        {industries.map(item => <li key={item.template}>
          <Link href={`/workspace/studio?template=${item.template}`}>
            <h3>{item.title}</h3>
            <p>{item.text}</p>
            <span>Start with this site <span aria-hidden="true">→</span></span>
          </Link>
        </li>)}
      </ul>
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

    <section className={`${styles.section} shell`} aria-labelledby="questions-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> Questions businesses ask</p>
        <h2 id="questions-heading">Get a straight answer before you spend.</h2>
        <p>Short, worked guides on the decisions Kenyan businesses face, using the same numbers as the calculator.</p>
      </div>
      <ul className={styles.questions}>
        {questions.map(item => <li key={item.href}><Link href={item.href}><strong>{item.q}</strong><span>{item.a}</span><em>Read guide →</em></Link></li>)}
      </ul>
      <Link className={styles.more} href="/solutions">See all guides and industry solutions <span aria-hidden="true">→</span></Link>
    </section>

    <section className={`${styles.final} theme-light shell`} aria-labelledby="final-heading">
      <div>
        <h2 id="final-heading">Start with this month&apos;s bill.</h2>
        <p>One minute, no account, and you will know whether solar and backup are worth a closer look. The Free plan includes {PLANS.free.calculationsPerMonth} saved calculations a month; Pro adds supplier quote comparison and bankable reports.</p>
      </div>
      <div className={styles.finalActions}>
        <Link className={styles.darkButton} href="#estimate">Try the free calculator <span aria-hidden="true">→</span></Link>
        <Link className={styles.secondary} href="/workspace/studio">Start a design</Link>
        <Link className={styles.secondary} href="/pricing">Pricing</Link>
      </div>
    </section>
    <JsonLd data={softwareLd()} />
  </PublicShell>;
}
