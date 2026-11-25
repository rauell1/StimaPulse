import type { Metadata } from "next";
import Link from "next/link";
import { solarResourceFor } from "@/domain/solar-resource";
import { LogoMark } from "@/features/brand/logo";
import { HeroEstimator } from "@/features/marketing/components/hero-estimator";
import { HomeFilmPlayer } from "@/features/marketing/components/home-film-player";
import { ProductShowcase } from "@/features/marketing/components/product-showcase";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { estimateSolar, kwhFromBill } from "@/features/marketing/solar-estimate";
import { pageMetadata } from "@/features/marketing/metadata";
import { publicCalculatorTariffs } from "@/features/marketing/solar-estimate-rates";
import { JsonLd, faqLd, softwareLd, videoLd, webPageLd } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/home-open.module.css";

const HOME_TITLE = "StimaPulse | Free Open-Source Solar, Battery & Energy Planning for Kenya";
const HOME_DESCRIPTION = "Built for Kenya: free open-source solar PV, battery backup, water pumping and EV charging software. Size systems from your KPLC bill across all 47 counties and export KES proposals in Word, PDF and Excel.";

export const metadata: Metadata = pageMetadata({
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  keywords: ["StimaPulse", "open source solar software", "solar for business Kenya", "commercial solar calculator", "solar payback Kenya", "battery backup for business", "KPLC tariffs", "solar proposal Kenya", "solar water pumping Kenya", "energy planning Kenya"],
  path: "/",
});

const EXAMPLE = { billKes: 60_000, daytimeSharePct: 70, essentialKw: 3, backupHours: 2 };
const EXAMPLE_TARIFF = "kplc-sc3-tou";
const CALCULATOR = "/tools/solar-calculator";

const steps = [
  {
    title: "Estimate from your bill",
    text: "Enter your monthly KPLC bill for instant solar size, battery backup, and monthly savings.",
    cost: "Free, no account.",
    href: CALCULATOR,
    link: "Open calculator",
  },
  {
    title: "Design your site",
    text: "Trace your roof or land, shape daily loads, pick verified equipment, and review costs in KES.",
    cost: "Free open workspace.",
    href: "/workspace/studio",
    link: "Open studio",
  },
  {
    title: "Share a proposal",
    text: "Export a live web report, branded PDF and Word proposal, Excel BoQ, and vector SLD.",
    cost: "100% free exports.",
    href: "/deliverables",
    link: "See what you get",
  },
] as const;

const sites = [
  {
    id: "grid",
    label: "Grid-connected",
    title: "Solar on grid power",
    text: "For daytime KPLC sites: factories, schools, offices and shops.",
    href: "/workspace/studio?new=1&architecture=grid-tied",
    link: "Plan grid solar",
    typical: [{ label: "factory", template: "tea-factory-100kw" }, { label: "school", template: "school-20kw" }],
  },
  {
    id: "hybrid",
    label: "With backup",
    title: "Solar with battery backup",
    text: "For outage protection or off-grid power: clinics, stations, lodges and farms.",
    href: "/workspace/studio?new=1&architecture=hybrid",
    link: "Plan solar and backup",
    typical: [{ label: "clinic", template: "hospital-50kw" }, { label: "petrol station", template: "petrol-station-15kw" }],
  },
  {
    id: "pumping",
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
    question: "Is StimaPulse completely free and open source?",
    answer: "Yes. Every engineering tool, full-year simulation, branded Word and PDF proposal export, financial model, and optimization study is 100% free with no paywalls or subscription tiers.",
  },
  {
    question: "Can I run StimaPulse on my laptop or self-host it for my team?",
    answer: "Yes. StimaPulse runs locally on a laptop with Docker and standard PostgreSQL (with zero external cloud accounts) and scales to Neon PostgreSQL, S3/R2 object storage, and multi-organization cloud deployments.",
  },
  {
    question: "Where does StimaPulse get its Kenya solar and tariff data?",
    answer: "StimaPulse uses reviewed Kenya Power (KPLC) tariff schedules including fuel, forex, levies and VAT, EPRA fuel prices and NASA POWER satellite solar resource data for all 47 Kenyan counties.",
  },
  {
    question: "Does StimaPulse install solar systems?",
    answer: "No. StimaPulse is independent open-source engineering software. Site surveys, electrical protection designs, installation and commissioning are carried out by licensed engineers and installers.",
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
  const monthlySavingLabel = `KES ${whole(example.annualSavingsKes / 12)}`;

  return (
    <PublicShell>
      <section className={styles.heroBand} aria-labelledby="hero-heading">
        <div className={styles.hero}>
          <div>
            <p className={styles.heroKicker}>
              <span className={styles.heroKickerDot} aria-hidden="true" />
              <LogoMark size={15} />
              <span>Built for Kenya · All 47 Counties · Open Source</span>
            </p>
            <h1 id="hero-heading">
              Solar, battery &amp; energy engineering <span className={styles.heroAccent}>built for Kenya.</span>
            </h1>
            <p id="hero-lede" className={styles.lede}>
              Turn your monthly KPLC electricity bill into a complete solar PV, battery backup, and financial plan. Grounded in gazetted EPRA/KPLC tariffs, 47-county solar data, and KES budgets, 100% free and open source.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primary} href={CALCULATOR}>
                Try the free KPLC calculator <span aria-hidden="true">→</span>
              </Link>
              <Link className={styles.secondary} href="/workspace/studio">
                Launch Design Studio
              </Link>
            </div>
            <ul className={styles.trustStrip}>
              <li>Reviewed <Link href="/kenya-electricity-tariffs">KPLC tariffs</Link></li>
              <li><Link href="/solar">All 47 Kenyan counties</Link></li>
              <li>EPRA fuel &amp; KES budgets</li>
              <li>100% free &amp; open source</li>
            </ul>
          </div>

          <HeroEstimator
            rates={rates}
            monthlyPeakSunHours={monthlyPeakSunHours}
            initialBillKes={EXAMPLE.billKes}
            daytimeSharePct={EXAMPLE.daytimeSharePct}
            essentialKw={EXAMPLE.essentialKw}
            backupHours={EXAMPLE.backupHours}
          />
        </div>
      </section>

      <div className={styles.page}>
        <section className={styles.section} aria-labelledby="showcase-heading">
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.sectionKicker}>Inside the platform</p>
              <h2 id="showcase-heading" className={styles.sectionHeading}>Built for Kenyan EPC and business workflows</h2>
              <p className={styles.sectionSub}>One cohesive workspace from satellite rooftop mapping in Nairobi, Mombasa or Kisumu to board-ready KES proposals.</p>
            </div>
            <Link className={styles.headLink} href="/workspace/studio">Open studio <span aria-hidden="true">→</span></Link>
          </div>
          <ProductShowcase />
        </section>

        <section className={styles.section} aria-labelledby="steps-heading">
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.sectionKicker}>Workflow</p>
              <h2 id="steps-heading" className={styles.sectionHeading}>From your bill to a clear solar plan</h2>
              <p className={styles.sectionSub}>Three clear steps. Every tool and export is unlocked from day one.</p>
            </div>
            <Link className={styles.headLink} href="/how-it-works">How it works <span aria-hidden="true">→</span></Link>
          </div>
          <ol className={styles.steps}>
            {steps.map((step, index) => (
              <li key={step.title}>
                <div>
                  <div className={styles.stepMeta}>
                    <span className={styles.stepNum} aria-hidden="true">0{index + 1}</span>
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
              <p className={styles.sectionKicker}>Templates</p>
              <h2 id="sites-heading" className={styles.sectionHeading}>Built for your kind of site</h2>
              <p className={styles.sectionSub}>Start from how your site uses power, or open a prefilled commercial template.</p>
            </div>
            <Link className={styles.headLink} href="/solutions">Explore solutions <span aria-hidden="true">→</span></Link>
          </div>
          <ul className={styles.sites}>
            {sites.map((site) => (
              <li key={site.title}>
                <div>
                  <span className={styles.siteLabel}>
                    {site.id === "grid" && (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="4" />
                        <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
                      </svg>
                    )}
                    {site.id === "hybrid" && (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="2" y="7" width="16" height="10" rx="2" />
                        <path d="M22 10v4M7 10v4M13 10v4" />
                      </svg>
                    )}
                    {site.id === "pumping" && (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 3s-5.5 6.2-5.5 10a5.5 5.5 0 0 0 11 0C17.5 9.2 12 3 12 3z" />
                        <path d="M5 21h14" />
                      </svg>
                    )}
                    <span>{site.label}</span>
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
                <Link className={styles.siteLink} href={site.href}>{site.link} <span aria-hidden="true">→</span></Link>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="arch-heading">
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.sectionKicker}>Deployment</p>
              <h2 id="arch-heading" className={styles.sectionHeading}>Starts on a laptop. Scales to cloud Postgres.</h2>
              <p className={styles.sectionSub}>No vendor lock-in. Run StimaPulse locally with one Docker command, or deploy the exact same PostgreSQL schema for a multi-organization EPC team.</p>
            </div>
            <Link className={styles.headLink} href="/pricing">Open-source options <span aria-hidden="true">→</span></Link>
          </div>
          <div className={styles.archGrid}>
            <article className={styles.archCard}>
              <h3>Laptop / Single-User Mode</h3>
              <p>Zero cloud accounts, zero billing keys. Runs directly against local PostgreSQL 16 with local filesystem storage and instant single-user access.</p>
              <pre className={styles.codePill}>docker compose -f docker-compose.local.yml up -d &amp;&amp; npm run dev</pre>
              <ul className={styles.archList}>
                <li>Standard PostgreSQL driver with all 41 migrations</li>
                <li>Optional local AI via Ollama or any OpenAI-compatible URL</li>
                <li>In-memory rate limiting and inline background jobs</li>
              </ul>
            </article>
            <article className={`${styles.archCard} ${styles.archCardDark}`}>
              <h3>Scalable Cloud / Team Database</h3>
              <p>Upgrade to a hosted multi-tenant EPC platform by pointing the same codebase at Neon PostgreSQL, S3/R2 object storage, and Redis.</p>
              <pre className={styles.codePill}>DATABASE_DRIVER=neon-http · AUTH_MODE=neon · DEPLOYMENT_TOPOLOGY=distributed</pre>
              <ul className={styles.archList}>
                <li>Row-Level Security (RLS) multi-organization isolation</li>
                <li>Cloudflare Workers, Vercel, or containerized Node deployment</li>
                <li>S3 / Cloudflare R2 artifact storage and distributed queues</li>
              </ul>
            </article>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="film-heading">
          <div className={styles.mediaFaq}>
            <div>
              <p className={styles.sectionKicker}>Walkthrough</p>
              <h2 id="film-heading" className={styles.sectionHeading}>See StimaPulse in 37 seconds</h2>
              <p className={styles.filmSub}>Follow one electricity bill from first estimate to a shareable proposal.</p>
              <HomeFilmPlayer summary={`KES ${whole(EXAMPLE.billKes)}/mo bill -> ${example.pvKwp.toFixed(1)} kWp, saving ${monthlySavingLabel}/mo`} />
            </div>

            <div>
              <p className={styles.sectionKicker}>FAQ</p>
              <h2 id="home-faq-heading" className={styles.sectionHeading}>Questions about StimaPulse</h2>
              <div className={styles.faqList}>
                {homeFaqs.map((faq) => (
                  <details key={faq.question}>
                    <summary>{faq.question}</summary>
                    <p>{faq.answer}</p>
                  </details>
                ))}
              </div>
              <div className={styles.faqLinks}>
                <Link className={styles.headLink} href="/guides">Guides</Link>
                <Link className={styles.headLink} href="/methodology">Methodology</Link>
                <Link className={styles.headLink} href="/pricing">Open Source</Link>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="final-heading">
          <div>
            <h2 id="final-heading">Start with this month&apos;s KPLC bill on StimaPulse</h2>
            <p>
              Run a free Kenya solar estimate in 60 seconds, or launch the open-source workspace for full engineering reports, optimization, and branded KES proposals in Word and PDF.
            </p>
          </div>
          <div className={styles.actions}>
            <Link className={styles.primary} href={CALCULATOR}>Try the free calculator <span aria-hidden="true">→</span></Link>
            <Link className={styles.closingSecondary} href="/workspace/studio">Launch Studio</Link>
          </div>
        </section>
      </div>

      <JsonLd
        data={[
          webPageLd({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/", speakableSelectors: ["h1", "#hero-lede"] }),
          softwareLd(),
          videoLd({
            name: "StimaPulse in 37 seconds: from an electricity bill to a solar proposal",
            description: "A short walkthrough showing how StimaPulse turns a KPLC electricity bill into a solar and battery estimate, a site design and a shareable proposal.",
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
