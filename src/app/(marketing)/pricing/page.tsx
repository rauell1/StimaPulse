import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { NextStep } from "@/features/marketing/components/next-step";
import { pageMetadata } from "@/features/marketing/metadata";
import { PLAN_OFFERS, PRO_CHECKOUT_URL, PRO_PRICE_KES } from "@/features/marketing/offer";
import { JsonLd, breadcrumbLd, faqLd, webPageLd } from "@/features/marketing/structured-data";
import { PLANS } from "@/lib/billing/plans";
import publicStyles from "@/features/marketing/public.module.css";
import styles from "@/features/marketing/home.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Pricing",
  description: `The StimaPulse solar calculator and workspace are free to start. Pro adds professional reports, supplier quote comparison and higher limits for KES ${PRO_PRICE_KES} a month per organization while StimaPulse is in testing.`,
  path: "/pricing",
});

const faqs = [
  ["Is the calculator really free?", "Yes. The public calculator needs no account and has no limit. It gives a first estimate from your bill using reviewed KPLC tariffs."],
  ["What is a full calculation?", `In the workspace, planning previews update as you type and are unlimited. A full calculation is the saved, versioned result that reports are built from. Free includes ${PLANS.free.calculationsPerMonth} a month; reopening a saved result does not use another.`],
  ["How much does Pro cost?", `KES ${PRO_PRICE_KES} a month for your whole team while StimaPulse is in testing. Each payment covers one month and does not renew automatically. The calculator and the Free plan stay free.`],
  ["How do I pay for Pro?", "Choose Get Pro and pay by M-Pesa through Tihada. You get a prompt on your phone. Enter the email you want to use for StimaPulse; if you already have a workspace, use the email you sign in with. New customers get a private invitation by email to set a password and name their organization. Once payment is confirmed, Pro is switched on for your whole organization."],
  ["What happens if Pro expires?", "Your organization moves back to the Free allowances. Saved projects and results stay available."],
  ["Does the plan change the accuracy of results?", "No. The calculations are the same on every plan. Pro adds capacity, professional reports and the tools you need when preparing to buy."],
  ["How do I get a workspace?", "Sign in if your organization already uses StimaPulse. If not, join the waitlist from the sign-in page or talk to us, and we will set up access for your business."],
] as const;

export default function PricingPage() {
  return <PublicShell>
    <header className={`${publicStyles.pageHero} shell`}>
      <p className="eyebrow"><span /> Pricing</p>
      <h1>Start free. Pay only when you are ready to buy.</h1>
      <p>Most businesses can answer &quot;is solar worth it?&quot; on the free plan. Pro is for when you are preparing a purchase, sharing reports or planning several sites.</p>
    </header>
    <section className="shell" aria-label="Plans">
      <div className={styles.plans}>
        {PLAN_OFFERS.map(plan => <article key={plan.id} className={plan.id === "pro" ? `${styles.plan} ${styles.planFeatured}` : styles.plan}>
          <h2>{plan.name}</h2>
          <p className={styles.price}>{plan.price}<small>{plan.priceNote}</small></p>
          <p>{plan.summary}</p>
          <ul>{plan.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
          {plan.id === "free"
            ? <Link className={`primary-button ${styles.primary}`} href="/tools/solar-calculator">Try the free calculator <span aria-hidden="true">→</span></Link>
            : <>
              <a className={`${styles.darkButton} ${styles.primary}`} href={PRO_CHECKOUT_URL}>Get Pro with M-Pesa <span aria-hidden="true">→</span></a>
              <p className={styles.planNote}>Pay once by M-Pesa through Tihada; no automatic renewal. Already have a workspace? Use the email you sign in with. Questions? <Link href="/contact">Talk to us</Link>.</p>
            </>}
        </article>)}
      </div>
    </section>
    <section className={`${styles.section} ${styles.faq} shell`} aria-labelledby="pricing-faq">
      <div className={styles.head}><h2 id="pricing-faq">Questions about plans</h2></div>
      {faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
    <NextStep />
    <JsonLd
      data={[
        webPageLd({
          title: "Pricing | StimaPulse",
          description: `The StimaPulse solar calculator and workspace are free to start. Pro adds professional reports, supplier quote comparison and higher limits for KES ${PRO_PRICE_KES} a month per organization while StimaPulse is in testing.`,
          path: "/pricing",
        }),
        breadcrumbLd([{ name: "Pricing", path: "/pricing" }]),
        faqLd(faqs.map(([question, answer]) => ({ question, answer }))),
      ]}
    />
  </PublicShell>;
}
