import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { pageMetadata } from "@/features/marketing/metadata";
import { JsonLd, breadcrumbLd, webPageLd } from "@/features/marketing/structured-data";
import styles from "@/features/marketing/public.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Energy and EV planning for schools",
  description:
    "Plan school solar, storage, and EV charging with StimaPulse: a clear evidence pack for leadership, procurement, and qualified engineering review.",
  path: "/solutions/schools",
});

const decisionPack = [
  ["Campus baseline", "Operating schedules, utility and fuel use, existing assets, constraints, and gaps in the available information."],
  ["Charging demand", "The school vehicles you plan to electrify: daily distances, battery sizes, when they are parked and how the fleet may grow."],
  ["Option comparison", "Comparable solar, battery, grid, backup, and charging configurations with assumptions kept visible."],
  ["Investment case", "Indicative cost, savings, resilience, trade-offs, and simple payback context for leadership review."],
  ["Procurement schedule", "A structured equipment and service scope that makes supplier responses easier to compare."],
  ["Decision register", "Warnings, approvals, evidence sources, professional review gates, and the reason the preferred option was selected."],
] as const;

const engagementPath = [
  ["Kickoff", "Confirm the decision, stakeholders, available records, and the questions the school must answer."],
  ["Evidence review", "Organize bills, schedules, site information, fleet plans, quotations, and the RFQ. Record what is still missing."],
  ["Options", "Model credible configurations and compare their technical, operational, and commercial implications."],
  ["Decision pack", "Prepare a recommendation that leadership, finance, facilities, and advisers can review from the same evidence."],
  ["Procurement handoff", "Translate the approved direction into supplier requirements, evaluation criteria, and professional design gates."],
] as const;

const supplierRequirements = [
  "Electrical protection, earthing, isolation, and emergency procedures",
  "Charger compatibility, OCPP support, load management, metering, and reporting",
  "Equipment, battery, charger, and workmanship warranty terms",
  "Local support coverage, response targets, spare parts, and escalation routes",
  "Staff training, operating manuals, as-built records, and commissioning evidence",
  "Capacity and connection points for future fleet or campus expansion",
] as const;

export default function SchoolsAndCampusesPage() {
  return (
    <PublicShell>
      <section className={`${styles.schoolHero} shell`}>
        <div>
          <p className="eyebrow"><span /> Schools and campuses</p>
          <h1>Make the infrastructure decision clear before asking suppliers to price it.</h1>
          <p className={styles.schoolLede}>
            StimaPulse helps school leaders, facilities teams, advisers, and boards turn bills, bus schedules, site constraints, or an RFQ into one reviewable energy and EV charging decision.
          </p>
          <div className={styles.actions}>
            <Link className="primary-button" href="/contact">Request a school assessment <span aria-hidden="true">→</span></Link>
            <Link className="secondary-button" href="#decision-pack">See the decision pack</Link>
          </div>
          <p className={styles.note}>Start with what you have. Missing evidence is recorded as a decision gate, not silently assumed.</p>
        </div>
        <aside className={styles.schoolBrief} aria-label="School decision brief overview">
          <div className={styles.schoolBriefTop}><span>School decision brief</span><strong>Illustrative structure</strong></div>
          <h2>Campus energy and fleet transition</h2>
          <dl>
            <div><dt>Leadership needs</dt><dd>A clear investment case</dd></div>
            <div><dt>Facilities need</dt><dd>A workable operating plan</dd></div>
            <div><dt>Procurement needs</dt><dd>Comparable requirements</dd></div>
            <div><dt>Engineers need</dt><dd>Verified inputs and review gates</dd></div>
          </dl>
          <p>No client result, certification, or final design is implied by this example.</p>
        </aside>
      </section>

      <nav className={`${styles.schoolJumpNav} shell`} aria-label="On this page">
        <span>On this page</span>
        <Link href="#decision-pack">Decision pack</Link>
        <Link href="#engagement-path">Engagement path</Link>
        <Link href="#supplier-checklist">Supplier checklist</Link>
        <Link href="#evidence-boundary">Evidence boundary</Link>
      </nav>

      <section className={`${styles.schoolSection} shell`} id="decision-pack">
        <header className={styles.sectionHead}>
          <p className="eyebrow"><span /> What the school receives</p>
          <h2>A decision pack built for review, not a black-box answer.</h2>
          <p>Each output connects the recommendation to its source information, assumptions, limitations, and next action.</p>
        </header>
        <div className={styles.decisionPackGrid}>
          {decisionPack.map(([title, text], index) => (
            <article key={title}>
              <span>0{index + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={`${styles.schoolSection} shell`} id="engagement-path">
        <div className={styles.schoolSplitHeading}>
          <div>
            <p className="eyebrow"><span /> How the work progresses</p>
            <h2>A visible path from brief to procurement.</h2>
          </div>
          <p>The exact timing depends on site access, the completeness of records, stakeholder availability, and the professional studies required.</p>
        </div>
        <ol className={styles.engagementPath}>
          {engagementPath.map(([title, text], index) => (
            <li key={title}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div><h3>{title}</h3><p>{text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className={`${styles.procurementSection} shell`} id="supplier-checklist">
        <div>
          <p className="eyebrow"><span /> Procurement confidence</p>
          <h2>Make suppliers answer the questions that matter after installation.</h2>
          <p>A low equipment price is not the whole commercial offer. The procurement record should make safety, interoperability, warranty, support, training, and expansion commitments comparable.</p>
          <Link className={styles.inlineLink} href="/deliverables">Review all platform deliverables <span aria-hidden="true">→</span></Link>
        </div>
        <ul>
          {supplierRequirements.map((requirement) => <li key={requirement}>{requirement}</li>)}
        </ul>
      </section>

      <section className={`${styles.evidenceBoundary} shell`} id="evidence-boundary">
        <div>
          <p className="eyebrow"><span /> Evidence boundary</p>
          <h2>What the platform supports, and what qualified professionals must verify.</h2>
        </div>
        <div className={styles.boundaryGrid}>
          <article>
            <span>StimaPulse supports</span>
            <h3>Planning and decision control</h3>
            <p>Structured inputs, option comparison, documented assumptions, investment context, procurement requirements, and an auditable decision record.</p>
          </article>
          <article>
            <span>Professional verification</span>
            <h3>Site-specific engineering and delivery</h3>
            <p>Site surveys, network studies, protection design, stamped drawings, final equipment selection, installation, testing, and commissioning.</p>
          </article>
        </div>
        <div className={styles.boundaryLinks}>
          <Link href="/methodology">Read the methodology <span aria-hidden="true">→</span></Link>
          <Link href="/trust">Review trust and security <span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section className={`${styles.cta} shell`}>
        <div>
          <p className="eyebrow"><span /> Start with the decision</p>
          <h2>Bring the campus brief, fleet plan, quotation, or RFQ.</h2>
          <p>We will structure what is known, identify the evidence gaps, and define the next credible step.</p>
        </div>
        <Link className="primary-button" href="/contact">Request a school assessment <span aria-hidden="true">→</span></Link>
      </section>
      <JsonLd
        data={[
          webPageLd({
            title: "Energy and EV planning for schools | StimaPulse",
            description: "Plan school solar, storage, and EV charging with StimaPulse: a clear evidence pack for leadership, procurement, and qualified engineering review.",
            path: "/solutions/schools",
            speakableSelectors: ["h1", "section p"],
          }),
          breadcrumbLd([{ name: "Solutions", path: "/solutions" }, { name: "Schools", path: "/solutions/schools" }]),
        ]}
      />
    </PublicShell>
  );
}
