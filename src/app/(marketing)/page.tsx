import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { solarResourceFor } from "@/domain/solar-resource";
import { HeroShowcase } from "@/features/marketing/components/hero-showcase";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { SolarCalculator } from "@/features/marketing/components/solar-calculator";
import { pageMetadata } from "@/features/marketing/metadata";
import { GUIDES } from "@/features/marketing/guides";
import { BUSINESS_TYPES, PLAN_OFFERS } from "@/features/marketing/offer";
import { publicCalculatorTariffs } from "@/features/marketing/solar-estimate-rates";
import { JsonLd, softwareLd } from "@/features/marketing/structured-data";
import publicStyles from "@/features/marketing/public.module.css";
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
    title: "Estimate in a minute",
    tag: "Free, no account",
    text: "Enter your monthly KPLC bill. See the solar size, battery for backup, monthly savings and payback straight away.",
    image: "/visuals/shots/calculate.jpg",
    imageAlt: "StimaPulse instant solar and battery estimate calculator",
    href: "#estimate",
    link: "Try the calculator",
  },
  {
    title: "Build a proper plan",
    tag: "Free workspace",
    text: "Add your real power use, backup needs and equipment. Compare options side by side and keep every assumption visible.",
    points: ["Cost, savings and payback in KES", "Warnings when information is missing", "A report you can share with your team"],
    image: "/visuals/shots/system.jpg",
    imageAlt: "StimaPulse system sizing and power needs workspace",
    href: "/how-it-works",
    link: "How the workspace works",
  },
  {
    title: "Buy the right system once",
    tag: "Pro",
    text: "Ask suppliers to quote against the same requirements, then compare their prices, equipment and warranties like for like.",
    image: "/visuals/shots/quotes.jpg",
    imageAlt: "StimaPulse supplier quote comparison and procurement",
    href: "/articles/compare-solar-quotes-kenya",
    link: "How to compare quotes",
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
        <p className={styles.lede}>StimaPulse turns your electricity bill into a clear answer: the system your business needs, what it costs, what you save and how long it takes to pay back. Then it helps you compare supplier quotes, so you buy the right system once.</p>
        <div className={styles.actions}>
          <Link className="primary-button" href="#estimate">Try the free calculator <span aria-hidden="true">→</span></Link>
          <Link className={styles.secondary} href="/how-it-works">See how it works</Link>
        </div>
        <ul className={styles.reassure}><li>Free, no sign-up</li><li>Reviewed KPLC tariffs</li><li>Results in a minute</li></ul>
      </div>
      <HeroShowcase />
    </section>

    <nav className={`${styles.audience} shell`} aria-label="Solutions by business type">
      <span>Built for</span>
      {BUSINESS_TYPES.map(type => <Link key={type.href} href={type.href}>{type.label}</Link>)}
    </nav>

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
        <p className="eyebrow"><span /> How it works</p>
        <h2 id="steps-heading">From your bill to the right system, in three steps.</h2>
        <p>Start free. Go further only when you are ready to plan and buy.</p>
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
              <Image src={step.image} alt={step.imageAlt} width={500} height={312} loading="lazy" />
            </div>
          )}
          <Link className={styles.stepLink} href={step.href}>{step.link} <span aria-hidden="true">→</span></Link>
        </li>)}
      </ol>
      <div className={styles.journeyCard}>
        <div className={styles.journeyCardHead}>
          <h3>The verified customer journey</h3>
          <span>From initial electricity bill to bankable supplier quotes</span>
        </div>
        <figure>
          <Image
            src="/visuals/customer-journey.png"
            alt="StimaPulse Customer Journey: from first visit to supplier-ready proposal"
            width={1200}
            height={600}
            loading="lazy"
          />
          <figcaption>
            Test free without an account, configure your real load profile, calculate on verified tariffs, and generate shareable boardroom proposals.
          </figcaption>
        </figure>
      </div>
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

    <section className={`${styles.section} shell`} aria-labelledby="plans-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> Pricing</p>
        <h2 id="plans-heading">Start free. Upgrade when you are ready to buy.</h2>
      </div>
      <div className={styles.plans}>
        {PLAN_OFFERS.map(plan => <article key={plan.id} className={plan.id === "pro" ? `${styles.plan} ${styles.planFeatured}` : styles.plan}>
          <h3>{plan.name}</h3>
          <p className={styles.price}>{plan.price}<small>{plan.priceNote}</small></p>
          <ul>{plan.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
        </article>)}
      </div>
      <Link className={styles.more} href="/pricing">Compare plans in detail <span aria-hidden="true">→</span></Link>
    </section>

    <section className={`${styles.section} shell`} aria-labelledby="guides-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> Guides</p>
        <h2 id="guides-heading">Learn the basics in plain language.</h2>
      </div>
      <div className={publicStyles.related}><ul>{GUIDES.map(guide => <li key={guide.path}><Link href={guide.path}><strong>{guide.label}</strong><span>{guide.summary}</span></Link></li>)}</ul></div>
    </section>

    <section className={`${styles.final} shell`} aria-labelledby="final-heading">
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
