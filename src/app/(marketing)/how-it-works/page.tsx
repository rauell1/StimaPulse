import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { NextStep } from "@/features/marketing/components/next-step";
import { pageMetadata } from "@/features/marketing/metadata";
import publicStyles from "@/features/marketing/public.module.css";
import styles from "@/features/marketing/home.module.css";

export const metadata: Metadata = pageMetadata({
  title: "How it works",
  description: "How StimaPulse takes a business from its electricity bill to a costed solar, battery or EV charging plan and a fair comparison of supplier quotes.",
  path: "/how-it-works",
});

const businessSteps = [
  {
    title: "Estimate from your bill",
    tag: "Free calculator",
    text: "Enter your monthly KPLC bill, your tariff and how much power you use in daylight. You get a first answer on system size, backup, savings and payback.",
  },
  {
    title: "Describe your power needs",
    tag: "Workspace",
    text: "In the workspace, add your location, your monthly use or an equipment list, the tariff you are on and what must keep running in an outage. Your draft saves as you go.",
  },
  {
    title: "Choose and compare a system",
    tag: "Workspace",
    text: "Pick solar, battery and inverter options and see the upfront cost, first-year savings and payback. Compare alternatives side by side, with warnings when information is missing.",
  },
  {
    title: "Share a clear report",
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

    <section className="shell" aria-labelledby="business-heading">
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

    <section className={`${styles.section} shell`} aria-labelledby="supplier-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> For suppliers and installers</p>
        <h2 id="supplier-heading">Quote once, against a clear request.</h2>
        <p>When a business invites you to quote, StimaPulse gives you the requirements in one place instead of a long email thread.</p>
      </div>
      <ol className={styles.steps}>
        {supplierSteps.map(([title, text], index) => <li key={title}>
          <span className={styles.stepNum} aria-hidden="true">{index + 1}</span>
          <h3>{title}</h3>
          <p>{text}</p>
        </li>)}
      </ol>
    </section>

    <section className={`${styles.why} shell`} aria-labelledby="limits-heading">
      <div className={styles.head}>
        <p className="eyebrow"><span /> What to expect</p>
        <h2 id="limits-heading">Honest about what it does today.</h2>
        <p>StimaPulse is planning software. It helps you decide and buy well; it does not replace the people who build the system.</p>
      </div>
      <div className={styles.whyGrid}>
        <article><h3>Estimates, clearly labelled</h3><p>Results use reviewed KPLC tariffs and Kenyan solar data. They are planning figures, and the report says what still needs checking on site.</p></article>
        <article><h3>A licensed professional still signs off</h3><p>A site survey, electrical protection design, installation and commissioning remain the job of qualified, licensed professionals.</p></article>
        <article><h3>Coming next</h3><p>Automatic searches for the best system size, and live monitoring connections to inverters and meters, are being added. Until then the product says clearly when they are unavailable.</p></article>
        <article><h3>See how we calculate</h3><p>The methods, data sources and limits behind every number are published on the <Link href="/methodology">methodology page</Link>.</p></article>
      </div>
    </section>

    <NextStep />
  </PublicShell>;
}
