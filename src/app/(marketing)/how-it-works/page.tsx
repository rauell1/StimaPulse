import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/features/marketing/components/public-shell";
import { pageMetadata } from "@/features/marketing/metadata";
import styles from "@/features/marketing/public.module.css";

export const metadata: Metadata = pageMetadata({
  title: "How It Works | StimaPulse",
  description: "Learn how StimaPulse streamlines energy infrastructure decisions for businesses, schools, and solar suppliers.",
  path: "/how-it-works",
});

export default function HowItWorks() {
  return (
    <PublicShell>
      <section className={`${styles.hero} shell`}>
        <div>
          <p className="eyebrow"><span /> Workflows</p>
          <h1>How StimaPulse Works</h1>
          <p className={styles.lede}>
            StimaPulse is a collaborative decision platform connecting facility owners, 
            engineers, and solar suppliers. Select your profile below to see how it works for you.
          </p>
        </div>
      </section>

      <section className={`${styles.section} shell`} id="businesses">
        <div className={styles.sectionHead}>
          <p className="eyebrow"><span /> For Facility Owners</p>
          <h2>Commercial Businesses & Institutions</h2>
          <p>
            For facility managers and business owners looking to reduce energy costs, secure backup power, 
            or electrify a vehicle fleet. StimaPulse helps you plan, justify, and procure your system.
          </p>
        </div>
        <ol className={styles.outcomeGrid}>
          <li>
            <span>01</span>
            <h3>Profile Your Demand</h3>
            <p>
              Upload your utility bills or input your facility&apos;s energy usage. Add 
              any planned EV fleet schedules. StimaPulse builds a comprehensive 24-hour load profile.
            </p>
          </li>
          <li>
            <span>02</span>
            <h3>Generate Scenarios</h3>
            <p>
              The engine simulates thousands of combinations of solar arrays, battery capacities, and inverters 
              against local weather data and tariffs to find the most financially viable engineering design.
            </p>
          </li>
          <li>
            <span>03</span>
            <h3>Review the Business Case</h3>
            <p>
              Review the generated &quot;Client Proposal&quot;. You get transparent ROI, Levelized Cost of Energy (LCOE), 
              and payback period metrics, giving the boardroom the confidence to approve the capital expense.
            </p>
          </li>
          <li>
            <span>04</span>
            <h3>Procure (The Exchange)</h3>
            <p>
              Generate a Request for Quotation (RFQ) directly from the approved design. Invite trusted solar suppliers 
              via secure links, and receive normalized bids directly inside your workspace for an apples-to-apples comparison.
            </p>
          </li>
        </ol>
      </section>

      <section className={`${styles.darkSection} shell`} id="schools">
        <div className={styles.sectionHead}>
          <p className="eyebrow"><span /> For Education</p>
          <h2>Schools & Campuses</h2>
          <p>
            Schools face unique challenges: strict operational budgets, safeguarding requirements, 
            and distinct term-time vs. holiday energy patterns.
          </p>
        </div>
        <div className={styles.capabilityGrid}>
          <article>
            <h3>Term-time Load Modeling</h3>
            <p>Model energy consumption based on academic calendars. Ensure your battery sizing accounts for quiet weekends and intense weekday usage.</p>
          </article>
          <article>
            <h3>Bus Fleet Electrification</h3>
            <p>Map out school bus routes and dwell times. Ensure buses are charged using cheap solar during the day, ready for the afternoon run.</p>
          </article>
          <article>
            <h3>Board Approval Ready</h3>
            <p>Generate highly readable reports designed for school boards and trustees, translating complex engineering into clear financial outcomes.</p>
          </article>
          <article>
            <h3>Secure Vendor Selection</h3>
            <p>Use the Supplier Exchange Portal to maintain a strict, auditable procurement trail when selecting an installer, ensuring compliance with school spending policies.</p>
          </article>
        </div>
      </section>

      <section className={`${styles.section} shell`} id="suppliers">
        <div className={styles.sectionHead}>
          <p className="eyebrow"><span /> For Installers</p>
          <h2>Solar Suppliers & Contractors</h2>
          <p>
            StimaPulse makes bidding on commercial projects seamless, secure, and standardized. 
            No more messy email threads or misunderstood requirements.
          </p>
        </div>
        <ol className={styles.outcomeGrid}>
          <li>
            <span>01</span>
            <h3>Receive an Invitation</h3>
            <p>
              A client sends you a secure cryptographic link. You do not need to be a part of their 
              internal workspace - your identity remains strictly external.
            </p>
          </li>
          <li>
            <span>02</span>
            <h3>Review Strict Specifications</h3>
            <p>
              Access the Supplier Exchange Portal to view the exact PV size, battery capacity, and inverter 
              specifications the client requires, backed by deep engineering data.
            </p>
          </li>
          <li>
            <span>03</span>
            <h3>Submit a Sealed Bid</h3>
            <p>
              Submit your pricing, lead times, and warranties directly into the portal. Your data is protected by 
              mathematical database-level isolation. Competing suppliers can never see your bid.
            </p>
          </li>
          <li>
            <span>04</span>
            <h3>Win on Value</h3>
            <p>
              Because your bid is normalized against competitors based on exact specifications, clients can clearly see 
              the value of your equipment and warranties, rather than just the lowest bottom-line price.
            </p>
          </li>
        </ol>
      </section>

      <section className={`${styles.cta} shell`}>
        <div>
          <p className="eyebrow"><span /> Start your journey</p>
          <h2>Ready to streamline your energy decisions?</h2>
          <p>Whether you are sizing a system or responding to an RFQ, StimaPulse provides the platform you need.</p>
          <p>
            <Link className="text-link" href="/methodology">Read the engineering methodology <span aria-hidden="true">→</span></Link>
          </p>
        </div>
        <Link className="primary-button" href="/auth/sign-in">Open your workspace <span aria-hidden="true">→</span></Link>
      </section>
    </PublicShell>
  );
}
