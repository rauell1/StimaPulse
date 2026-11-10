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
  title: "StimaPulse | Solar, backup and water pumping decisions for Kenyan businesses",
  description: "Find out what solar, batteries, microgrids and water pumping cost your business, what you save and how long it takes to pay back. Free calculator and full engineering studio using reviewed KPLC tariffs.",
  keywords: ["solar for business Kenya", "commercial solar calculator", "solar payback Kenya", "battery backup for business", "KPLC tariffs", "compare solar quotes Kenya", "solar water pumping Kenya", "energy planning Kenya"],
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

/** The 3 specialized engineering systems with embedded industry quick-starts. */
const engineeringModes = [
  {
    id: "grid",
    badge: "Grid-Tied C&I",
    title: "Grid-Connected Solar",
    subtitle: "Commercial & Industrial (C&I)",
    desc: "Optimized for facilities on KPLC tariffs (CI1 to CI5). Shave expensive peak-hour demand and self-consume daytime solar without batteries.",
    bullets: [
      "KPLC EPRA TOU tariffs (CI1 to CI5)",
      "Zero export & reverse-power compliance",
      "Peak demand shaving & tariff matching",
    ],
    presets: [
      { label: "Factories and processing (100 kW)", template: "tea-factory-100kw" },
      { label: "Schools and campuses (20 kW)", template: "school-20kw" },
    ],
    ctaHref: "/workspace/studio?new=1&architecture=grid-tied",
    ctaLabel: "Launch Grid-Tied Sizing",
  },
  {
    id: "hybrid",
    badge: "Microgrid & BESS",
    title: "Standalone & Hybrid",
    subtitle: "Microgrid with Battery BESS",
    desc: "Full off-grid or grid-interactive microgrids. Size LFP battery storage with ASTM Rainflow life and synchronize diesel generators with zero wet-stacking.",
    bullets: [
      "LFP battery bank sizing with ASTM Rainflow",
      "Diesel generator sync (zero wet-stacking)",
      "Blackout protection & critical circuit backup",
    ],
    presets: [
      { label: "Clinics and hospitals (50 kW)", template: "hospital-50kw" },
      { label: "Petrol stations and shops (15 kW)", template: "petrol-station-15kw" },
    ],
    ctaHref: "/workspace/studio?new=1&architecture=hybrid",
    ctaLabel: "Launch Hybrid Sizing",
  },
  {
    id: "pumping",
    badge: "Hydrogeology",
    title: "Solar Water Pumping",
    subtitle: "Boreholes & Irrigation",
    desc: "Borehole hydrogeology, step-drawdown field tests (SWL, PWL, yield), total dynamic head (TDH), and pump sizing for irrigation, community water and commercial sites.",
    bullets: [
      "Step-drawdown tests (SWL, PWL, yield)",
      "Total dynamic head (TDH) & friction pipe losses",
      "Daily water volume (m³/day) & pump curve matching",
    ],
    presets: [
      { label: "Commercial borehole (15 kW)", template: "water-pumping-15kw" },
    ],
    ctaHref: "/workspace/studio?new=1&mode=water-pumping&template=water-pumping-15kw",
    ctaLabel: "Plan Water Pumping",
  },
] as const;

export default function Home() {
  const { tariffs } = publicCalculatorTariffs();
  const { monthlyPeakSunHours } = solarResourceFor("KE");

  return (
    <PublicShell>
      {/* ── Scroll 1: High-Impact Hero ─────────────────────────────────────────── */}
      <section className={`${styles.hero} shell`}>
        <div>
          <p className="eyebrow"><span /> Solar, backup power and water pumping for Kenyan businesses</p>
          <h1>Energy decisions, <em>made simple.</em></h1>
          <p className={styles.lede}>
            Find out what solar, batteries and water pumping cost your business, what you save, and how to compare supplier quotes fairly. Start with your electricity bill: no engineering knowledge needed.
          </p>
          <div className={styles.actions}>
            <Link className="primary-button" href="#estimate">Try the free calculator <span aria-hidden="true">→</span></Link>
            <Link className={styles.secondary} href="/workspace/studio">Start a design</Link>
          </div>
          <ul className={styles.reassure}>
            <li>Free, no sign-up</li>
            <li>Reviewed KPLC tariffs</li>
            <li>Kenya equipment catalogue</li>
            <li>Results in a minute</li>
          </ul>
        </div>
        <HeroShowcase />
      </section>

      {/* ── Scroll 2: Three Specialized Engineering Systems ────────────────────── */}
      <section className={`${styles.section} shell`} aria-labelledby="systems-heading">
        <div className={styles.head}>
          <p className="eyebrow"><span /> Built for your kind of site</p>
          <h2 id="systems-heading">Three specialized engineering modes.</h2>
          <p>Start from a site like yours with typical power use, backup hours and tariff. Adjust anything to match your site in the Design studio.</p>
        </div>
        <div className={styles.engineeringModes}>
          {engineeringModes.map((mode) => (
            <div key={mode.id} className={styles.engineeringCard} data-mode={mode.id}>
              <div>
                <div className={styles.engineeringTop}>
                  <span className={styles.engineeringIcon} aria-hidden="true">
                    {mode.id === "grid" && (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 2v20M5 7h14M3 14h18M7 21l5-19 5 19" />
                      </svg>
                    )}
                    {mode.id === "hybrid" && (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="2" y="7" width="16" height="12" rx="2" />
                        <path d="M6 11v4M12 11v4M18 10h2a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2" />
                      </svg>
                    )}
                    {mode.id === "pumping" && (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 2a5 5 0 0 0-5 5c0 3.5 5 9 5 9s5-5.5 5-9a5 5 0 0 0-5-5z" />
                        <circle cx="12" cy="7" r="2" />
                        <path d="M5 18h14M3 22h18" />
                      </svg>
                    )}
                  </span>
                  <span className={styles.engineeringBadge}>{mode.badge}</span>
                </div>
                <h3 className={styles.engineeringTitle}>{mode.title}</h3>
                <p className={styles.engineeringSubtitle}>{mode.subtitle}</p>
                <p className={styles.engineeringDesc}>{mode.desc}</p>
                <ul className={styles.engineeringBullets}>
                  {mode.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              </div>

              <div>
                <div className={styles.engineeringPresets}>
                  <span className={styles.engineeringPresetsLabel}>Start with this site:</span>
                  {mode.presets.map((preset) => (
                    <Link
                      key={preset.template}
                      className={styles.engineeringPresetLink}
                      href={`/workspace/studio?template=${preset.template}`}
                    >
                      {preset.label}
                    </Link>
                  ))}
                </div>
                <Link className={styles.engineeringCta} href={mode.ctaHref}>
                  {mode.ctaLabel} <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Scroll 3: 4-Step Journey + Free Calculator + Bankable CTA ───────────── */}
      <section className={`${styles.section} shell`} aria-labelledby="steps-heading">
        <div className={styles.head}>
          <p className="eyebrow"><span /> How it works</p>
          <h2 id="steps-heading">From your bill to the right supplier, in four steps.</h2>
          <p>Start with a free estimate. Each step builds on the last, so nothing you enter is lost on the way.</p>
        </div>
        <ol className={`${styles.steps} ${styles.journey}`}>
          {steps.map((step, index) => (
            <li key={step.title}>
              <span className={styles.stepNum} aria-hidden="true">{index + 1}</span>
              <span className={styles.tag}>{step.tag}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
              <ul>
                {step.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <Link className={styles.stepLink} href={step.href}>
                {step.link} <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <div id="estimate" className={`${styles.estimateHead} shell`}>
        <div className={styles.head}>
          <p className="eyebrow"><span /> Step 1: free calculator</p>
          <h2>Try it with your own bill.</h2>
          <p>It starts with a typical business on the small commercial tariff. Change the bill, tariff and daytime use to match yours.</p>
        </div>
      </div>
      <SolarCalculator
        tariffs={tariffs}
        defaultTariff={BUSINESS_TARIFF}
        monthlyPeakSunHours={monthlyPeakSunHours}
        heading="Your business estimate"
        start={BUSINESS_START}
      />

      <section className={`${styles.final} theme-light shell`} aria-labelledby="final-heading">
        <div>
          <h2 id="final-heading">Start with this month&apos;s bill.</h2>
          <p>
            One minute, no account, and you will know whether solar and backup are worth a closer look. The Free plan includes {PLANS.free.calculationsPerMonth} saved calculations a month; Pro adds supplier quote comparison and bankable reports.
          </p>
        </div>
        <div className={styles.finalActions}>
          <Link className={styles.darkButton} href="#estimate">
            Try the free calculator <span aria-hidden="true">→</span>
          </Link>
          <Link className={styles.secondary} href="/workspace/studio">
            Start a design
          </Link>
          <Link className={styles.secondary} href="/pricing">
            Pricing
          </Link>
        </div>
      </section>

      <JsonLd data={softwareLd()} />
    </PublicShell>
  );
}
