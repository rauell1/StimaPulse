import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { NextStep } from "@/features/marketing/components/next-step";
import { pageMetadata } from "@/features/marketing/metadata";
import { JsonLd, breadcrumbLd, faqLd, webPageLd } from "@/features/marketing/structured-data";
import publicStyles from "@/features/marketing/public.module.css";
import styles from "@/features/marketing/home.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Open Source & Free Forever",
  description: "StimaPulse is 100% open-source and free to use. Run 8,760-hour solar simulations, export branded Word and PDF proposals, model project finance, and self-host from a laptop to production Postgres.",
  path: "/pricing",
});

const faqs = [
  ["Is StimaPulse really free and open source?", "Yes. Every engineering capability, including 8,760-hour simulation, branded Word and PDF proposals, optimization studies, project finance, fleet planning, and monitoring tools, is unlocked for every user with no subscription fees."],
  ["Can I run StimaPulse locally on my laptop?", "Yes. StimaPulse runs locally with standard PostgreSQL via Docker Compose and supports single-user laptop mode with zero external cloud accounts required."],
  ["Can I scale it for a commercial EPC team?", "Yes. The exact same codebase and PostgreSQL schema scale seamlessly to managed PostgreSQL (such as Neon), S3/R2 object storage, and Redis for multi-organization teams."],
  ["Can I connect my own AI provider?", "Yes. StimaPulse works with any OpenAI-compatible endpoint (Ollama, vLLM, OpenRouter, NVIDIA NIM, OpenAI) via AI_BASE_URL and is completely optional."],
] as const;

export default function PricingPage() {
  return <PublicShell>
    <header className={`${publicStyles.pageHero} shell`}>
      <p className="eyebrow"><span /> Open Source for Kenya</p>
      <h1>100% open source. Free for every Kenyan engineer and business.</h1>
      <p>No paywalls, no per-seat fees, and no locked exports. Built on reviewed KPLC tariffs, EPRA fuel benchmarks, and all 47 Kenyan counties, scaling from your laptop to cloud Postgres.</p>
    </header>
    <section className="shell" aria-label="Deployment options">
      <div className={styles.plans}>
        <article className={styles.plan}>
          <h2>Laptop / Local Mode</h2>
          <p className={styles.price}>KES 0<small> / forever</small></p>
          <p>Run StimaPulse offline-friendly on your own laptop with local PostgreSQL and zero external SaaS accounts.</p>
          <ul>
            <li>Full Visual Design Studio and 8,760-hour chronological engine</li>
            <li>Branded Word (.docx), PDF, Excel (.xlsx), and CSV exports</li>
            <li>Project finance, multi-objective optimization, and fleet tools</li>
            <li>Single-user instant start or local team authentication</li>
          </ul>
          <Link className={`primary-button ${styles.primary}`} href="/tools/solar-calculator">Try the free calculator <span aria-hidden="true">→</span></Link>
        </article>
        <article className={`${styles.plan} ${styles.planFeatured}`}>
          <h2>Cloud / Team Scale</h2>
          <p className={styles.price}>KES 0<small> / open source</small></p>
          <p>Deploy the exact same codebase for multi-organization EPC teams with managed PostgreSQL, object storage, and Redis.</p>
          <ul>
            <li>Everything in Laptop Mode, with multi-organization RBAC</li>
            <li>Managed Neon or PostgreSQL database with Row-Level Security</li>
            <li>S3 / Cloudflare R2 report storage and distributed rate limiting</li>
            <li>Bring your own OpenAI-compatible AI model or local Ollama</li>
          </ul>
          <Link className={`primary-button ${styles.primary}`} href="/auth/register">Launch workspace <span aria-hidden="true">→</span></Link>
        </article>
      </div>
    </section>
    <section className={`${styles.section} ${styles.faq} shell`} aria-labelledby="pricing-faq">
      <div className={styles.head}><h2 id="pricing-faq">Questions about Open Source</h2></div>
      {faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
    <NextStep />
    <JsonLd
      data={[
        webPageLd({
          title: "Open Source & Free Forever | StimaPulse",
          description: "StimaPulse is 100% open-source and free to use, scaling from a single laptop to production PostgreSQL.",
          path: "/pricing",
        }),
        breadcrumbLd([{ name: "Open Source", path: "/pricing" }]),
        faqLd(faqs.map(([question, answer]) => ({ question, answer }))),
      ]}
    />
  </PublicShell>;
}
