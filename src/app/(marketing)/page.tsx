import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { pageMetadata } from "@/features/marketing/metadata";
import { GUIDES } from "@/features/marketing/guides";
import { JsonLd, softwareLd } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";

export const metadata: Metadata = pageMetadata({
  title: "StimaPulse | Solar, battery and EV charging planning for Kenya and Africa",
  description: "Size solar PV, batteries and EV charging, compare options against KPLC tariffs, and turn the results into proposals and supplier comparisons. For schools, businesses and fleets in Kenya and across Africa.",
  keywords: ["solar planning software", "solar sizing Kenya", "EV charging planning", "battery backup", "KPLC tariffs", "commercial solar Kenya", "energy planning Africa"],
  path: "/",
});

const outcomes = [
  ["Assess", "Turn site, fleet, tariff, and operating data into a clear baseline."],
  ["Compare", "Test credible solar, storage, grid, and charging configurations."],
  ["Approve", "Give technical, finance, and leadership teams one decision record."],
  ["Procure", "Prepare structured requirements and compare supplier responses."],
  ["Monitor", "Reconcile the approved plan with measured operational evidence."],
] as const;
const sectors = [
  ["Schools and campuses", "Plan safe, reliable infrastructure around bus schedules, safeguarding, budgets, and long-term operations.", "/solutions/schools"],
  ["Fleet operators", "Model charging demand, dwell windows, electricity costs, and phased fleet growth before equipment is selected."],
  ["Commercial facilities", "Compare energy cost, resilience, demand, and investment outcomes across realistic scenarios."],
  ["Advisers and delivery teams", "Keep assumptions, calculations, proposals, procurement records, and approvals connected."],
] as const;

export default function Home() {
  return <PublicShell>
    <section className={`${styles.hero} shell`}>
      <div><p className="eyebrow"><span /> Solar, backup power and EV charging</p><h1>Plan reliable power<br /><em>for your facility.</em></h1><p className={styles.lede}>Compare solar panels, batteries and EV charging for your school, business or fleet. Understand the estimated cost, savings and next steps.</p><div className={styles.actions}><Link className="primary-button" href="/contact">Request an assessment <span aria-hidden="true">→</span></Link><Link className="text-link" href="/auth/sign-in">Open your workspace <span aria-hidden="true">→</span></Link></div><p className={styles.note}>Planning support, not a substitute for a licensed site survey or final engineering design.</p></div>
      <aside className={styles.decision} aria-label="Example institutional decision record"><div className={styles.decisionTop}><span>Institutional decision record</span><strong>Evidence visible</strong></div><h2>Campus fleet electrification</h2><p>Keep your power needs, estimated costs and supplier requirements together.</p><dl><div><dt>Demand</dt><dd>Fleet schedule + site load</dd></div><div><dt>Integration</dt><dd>Solar + batteries + grid + backup</dd></div><div><dt>Delivery</dt><dd>Requirements + evaluation record</dd></div><div><dt>Operations</dt><dd>Monitoring + variance evidence</dd></div></dl><small>Illustrative workflow. Final designs require verified site data and qualified professionals.</small></aside>
    </section>
    <section className={`${styles.proofStrip} shell`} aria-label="Platform principles"><span>Transparent assumptions</span><span>Versioned calculations</span><span>Standards-aware workflows</span><span>Auditable decisions</span></section>
    <section className={`${styles.section} shell`}><div className={styles.sectionHead}><p className="eyebrow"><span /> One continuous workflow</p><h2>From your first question to a clear plan.</h2><p>Start with your power needs. Compare options, review the costs and share a plan with your team.</p></div><ol className={styles.outcomeGrid}>{outcomes.map(([title, text], index) => <li key={title}><span>0{index + 1}</span><h3>{title}</h3><p>{text}</p></li>)}</ol></section>
    <section className={`${styles.darkSection} shell`}><div className={styles.sectionHead}><p className="eyebrow"><span /> Built for accountable decisions</p><h2>Useful to the boardroom. Defensible in the technical review.</h2></div><div className={styles.capabilityGrid}><article><h3>Engineering basis</h3><p>Site demand, solar resource, tariffs, storage, charging load, constraints, and catalog provenance remain attached to the result.</p></article><article><h3>Commercial case</h3><p>Compare cost, savings, resilience, payback, and uncertainty without hiding the assumptions that drive them.</p></article><article><h3>Procurement readiness</h3><p>Move from an approved scenario into structured requirements, supplier records, quotation comparison, and decision history.</p></article><article><h3>Operational accountability</h3><p>Connect measured data and telemetry evidence when approved providers and site integrations are available.</p></article></div></section>
    <section className={`${styles.section} shell`}><div className={styles.sectionHead}><p className="eyebrow"><span /> Who it serves</p><h2>Infrastructure decisions with real consequences.</h2></div><div className={styles.sectorGrid}>{sectors.map(([title, text, href]) => <article key={title}><h3>{title}</h3><p>{text}</p>{href && <Link className={styles.cardLink} href={href}>Explore this workflow <span aria-hidden="true">→</span></Link>}</article>)}</div><Link className={styles.inlineLink} href="/solutions">Explore all solutions and institutional use cases <span aria-hidden="true">→</span></Link></section>
    <section className={`${styles.section} shell`} aria-labelledby="guides-heading"><div className={styles.sectionHead}><p className="eyebrow"><span /> Guides</p><h2 id="guides-heading">Solar, storage and EV charging, explained.</h2><p>Practical guides for Kenyan and African sites, built on the same data StimaPulse uses in its calculations.</p></div><div className={styles.related}><ul>{GUIDES.map(guide => <li key={guide.path}><Link href={guide.path}><strong>{guide.label}</strong><span>{guide.summary}</span></Link></li>)}</ul></div></section>
    <section className={`${styles.rfq} shell`}><div><p className="eyebrow"><span /> EV infrastructure readiness</p><h2>Answer the questions serious buyers ask.</h2></div><ul><li>What charging power and schedule does the fleet actually require?</li><li>Can the transformer, protection system, PV, battery, grid, and backup supply support it?</li><li>How will OCPP, load management, metering, alarms, and reporting work?</li><li>What must suppliers prove on safety, warranties, support, training, and expansion?</li></ul></section>
    <section className={`${styles.cta} shell`}><div><p className="eyebrow"><span /> Start with the decision</p><h2>Bring us the site, the fleet, or the RFQ.</h2><p>We will help structure the information, expose the missing evidence, and define the next credible step.</p></div><Link className="primary-button" href="/contact">Request an assessment <span aria-hidden="true">→</span></Link></section>
    <JsonLd data={softwareLd()} />
  </PublicShell>;
}
