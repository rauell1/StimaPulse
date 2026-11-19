import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { NextStep } from "@/features/marketing/components/next-step";
import { pageMetadata } from "@/features/marketing/metadata";
import { JsonLd, breadcrumbLd, webPageLd } from "@/features/marketing/structured-data";
import publicStyles from "@/features/marketing/public.module.css";
import styles from "@/features/marketing/home.module.css";

export const metadata: Metadata = pageMetadata({
  title: "How it works",
  description: "How StimaPulse takes a business from its electricity bill to a costed solar, battery or EV charging plan and a fair comparison of supplier quotes.",
  path: "/how-it-works",
});

const businessSteps = [
  {
    title: "Quick estimate",
    tag: "Free calculator",
    text: "Enter your monthly KPLC bill, your tariff and how much power you use in daylight. You get a first answer on system size, backup, savings and payback.",
  },
  {
    title: "Quick quote",
    tag: "Workspace, free account",
    text: "Tell us how much power you need and how many hours of backup. See the exact equipment, a parts list and a budget price on one screen.",
  },
  {
    title: "Full assessment",
    tag: "Workspace, free account",
    text: "Add your location, your bills or meter readings, the tariff you are on and what must keep running in an outage. We work it out hour by hour for a full year and check the equipment fits together. Your draft saves as you go.",
  },
  {
    title: "Share a clear proposal",
    tag: "Web report free, Word and PDF on Pro",
    text: "Every saved result keeps its assumptions, charts and equipment checks together, so a director, board or lender can see what the numbers rest on.",
  },
  {
    title: "Get and compare supplier quotes",
    tag: "Pro",
    text: "Invite suppliers to quote against the same requirements through a private link. Compare their prices, equipment, lead times and warranties like for like.",
  },
] as const;

const supplierSteps = [
  ["Receive a private invitation", "The business sends you a link to its request. You do not need to join their workspace."],
  ["See exactly what is needed", "The request shows the system size, battery, inverter and other requirements you are quoting for."],
  ["Submit your quote", "Enter your price, equipment, lead time and warranty. Other suppliers cannot see your quote."],
  ["Compete on value", "Because every quote answers the same requirements, the business can see what your equipment and warranty are worth, not only the bottom line."],
] as const;

export default function HowItWorksPage() {
  return <PublicShell>
    <header className={`${publicStyles.pageHero} shell`}>
      <p className="eyebrow"><span /> How it works</p>
      <h1>From your electricity bill to the right system.</h1>
      <p>StimaPulse breaks a big energy purchase into small, clear steps. Start with a free estimate, build a plan you can share, then compare supplier quotes on the same basis.</p>
    </header>

    <section className={`${styles.section} ${styles.afterCalculator} shell`} aria-labelledby="business-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> For businesses</p>
        <h2 id="business-heading">Five steps, and you can stop after any of them.</h2>
      </div>
      <ol className={styles.steps}>
        {businessSteps.map((step, index) => <li key={step.title}>
          <span className={styles.stepNum} aria-hidden="true">{index + 1}</span>
          <span className={styles.tag}>{step.tag}</span>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
        </li>)}
      </ol>
      <div className={styles.actions}>
        <Link className="primary-button" href="/tools/solar-calculator">Start with the free calculator <span aria-hidden="true">→</span></Link>
        <Link className={styles.secondary} href="/pricing">What is free and what is Pro</Link>
      </div>
    </section>

    <section className={`${styles.why} shell`} aria-labelledby="limits-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> What to expect</p>
        <h2 id="limits-heading">Honest about what it does today.</h2>
        <p>
          StimaPulse is planning software. Results are estimates from reviewed KPLC tariffs and Kenyan solar data, and each report says what still needs checking on site. A licensed professional still surveys the site, designs the protection and installs the system. <Link href="/methodology">See how we calculate</Link>.
        </p>
      </div>
    </section>

    <section className={`${styles.section} shell`} aria-labelledby="supplier-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> For suppliers and installers</p>
        <h2 id="supplier-heading">Quote once, against a clear request.</h2>
        <p>When a business invites you to quote, StimaPulse gives you the requirements in one place instead of a long email thread.</p>
      </div>
      <ol className={`${styles.steps} ${styles.stepsFour}`}>
        {supplierSteps.map(([title, text], index) => <li key={title}>
          <span className={styles.stepNum} aria-hidden="true">{index + 1}</span>
          <h3>{title}</h3>
          <p>{text}</p>
        </li>)}
      </ol>
    </section>

    <NextStep />
    <JsonLd
      data={[
        webPageLd({
          title: "How it works | StimaPulse",
          description: "How StimaPulse takes a business from its electricity bill to a costed solar, battery or EV charging plan and a fair comparison of supplier quotes.",
          path: "/how-it-works",
        }),
        breadcrumbLd([{ name: "How it works", path: "/how-it-works" }]),
      ]}
    />
  </PublicShell>;
}
