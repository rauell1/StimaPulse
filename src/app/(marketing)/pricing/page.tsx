import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { NextStep } from "@/features/marketing/components/next-step";
import { pageMetadata } from "@/features/marketing/metadata";
import { PLAN_OFFERS } from "@/features/marketing/offer";
import { JsonLd, breadcrumbLd, faqLd, webPageLd } from "@/features/marketing/structured-data";
import { PLANS } from "@/lib/billing/plans";
import publicStyles from "@/features/marketing/public.module.css";
import styles from "@/features/marketing/home.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Pricing",
  description: "Every StimaPulse workspace feature is free. Create an account, set up your organization and start building.",
  path: "/pricing",
});

const faqs = [
  ["Does StimaPulse cost anything?", "No. Every workspace feature is free to use, with no paid plan or payment required."],
  ["What is included?", "All project, assessment, simulation, proposal, export, custom tariff, optimization, finance, fleet, monitoring and proposal-video tools are included."],
  ["Are there usage limits?", `A shared fair-use safeguard allows ${PLANS.free.calculationsPerMonth.toLocaleString("en-KE")} saved calculations per month and ${PLANS.free.calculationsPerDay} per day. It protects service capacity and does not unlock or withhold any features based on payment.`],
  ["How do I get started?", "Create an account, verify your email if prompted, name your organization and start building. Workspace owners can invite teammates."],
] as const;

export default function PricingPage() {
  return <PublicShell>
    <header className={`${publicStyles.pageHero} shell`}>
      <p className="eyebrow"><span /> Pricing</p>
      <h1>Every feature. Free to use.</h1>
      <p>Create an account, set up your organization and start building. There are no paid plans or feature upgrades.</p>
    </header>
    <section className="shell" aria-label="Plans">
      <div className={styles.plans}>
        {PLAN_OFFERS.map(plan => <article key={plan.id} className={`${styles.plan} ${styles.planFeatured}`}>
          <h2>{plan.name}</h2>
          <p className={styles.price}>{plan.price}<small>{plan.priceNote}</small></p>
          <p>{plan.summary}</p>
          <ul>{plan.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
          <Link className={`primary-button ${styles.primary}`} href="/auth/register">Create your free account <span aria-hidden="true">→</span></Link>
        </article>)}
      </div>
    </section>
    <section className={`${styles.section} ${styles.faq} shell`} aria-labelledby="pricing-faq">
      <div className={styles.head}>      <h2 id="pricing-faq">Questions about free access</h2></div>
      {faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
    <NextStep />
    <JsonLd
      data={[
        webPageLd({
          title: "Pricing | StimaPulse",
          description: "Every StimaPulse workspace feature is free. Create an account and start building.",
          path: "/pricing",
        }),
        breadcrumbLd([{ name: "Pricing", path: "/pricing" }]),
        faqLd(faqs.map(([question, answer]) => ({ question, answer }))),
      ]}
    />
  </PublicShell>;
}
