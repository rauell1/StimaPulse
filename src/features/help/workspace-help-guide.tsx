"use client";

import { useEffect, useId, useRef, useState, useMemo } from "react";
import styles from "./workspace-help-guide.module.css";

interface HelpSection {
  id: string;
  category: string;
  title: string;
  badge: string;
  summary: string;
  definitions: Array<{ term: string; meaning: string }>;
  proTip: string;
  suggestedPrompt: string;
}

// Ordered to follow the guided assessment steps (see plan-steps.ts).
const HELP_SECTIONS: HelpSection[] = [
  {
    id: "design-studio-journey",
    category: "Design Studio",
    title: "5-Step Project Journey & Design Studio",
    badge: "Workflow",
    summary:
      "Every project follows one five-step journey: 1. Design (Visual Studio), 2. Details (Full Assessment), 3. Results (8,760h Simulation), 4. Proposal (Client PDF/Word/Video), and 5. Quotes (Supplier RFQ).",
    definitions: [
      {
        term: "Roof & Land Polygon Sizing",
        meaning:
          "Click the corners of a roof or open land plot on the satellite map. StimaPulse applies a 70% packing factor on roofs (for fire-access paths and setbacks) and 50% on open ground (for row spacing) to calculate maximum panel count and kWp capacity.",
      },
      {
        term: "County-Smart Sunshine",
        meaning:
          "Selecting a Kenya county or drawing a site outline automatically fetches the NASA POWER 12-month satellite solar and temperature record for that location.",
      },
      {
        term: "Single-Line Diagram (SLD)",
        meaning:
          "Generated in Step 7 of the Design Studio: an IEC 60364-7-712 electrical schematic with string Voc/MPPT checks, DC/AC cable sizing, breaker ratings, and downloadable SVG/PDF sheets.",
      },
      {
        term: "One-Click Supplier RFQ",
        meaning:
          "Converts the sized Bill of Materials (panels, inverters, batteries, protection gear) into a blind Request for Quotation so suppliers can bid on exact quantities.",
      },
    ],
    proTip:
      "Start in the Design Studio for rapid visual layout and equipment selection, then click 'Continue in the full assessment' whenever a project requires debt financing, custom generator dispatch, or tariff audit trails.",
    suggestedPrompt: "How does StimaPulse calculate usable roof area and string protection in the Design Studio?",
  },
  {
    id: "site-solar",
    category: "Site & Solar",
    title: "Site Location & Solar Resource",
    badge: "Input",
    summary:
      "Defines geographic solar irradiance, monthly insolation curves, tilt angle, and local weather patterns for the project location.",
    definitions: [
      {
        term: "Peak Sun Hours (PSH)",
        meaning:
          "The equivalent number of hours per day at standard test conditions (1,000 W/m2) of solar irradiance received by the array.",
      },
      {
        term: "Representative Month",
        meaning:
          "The specific calendar month used for interactive 24-hour previews. The annual assessment computes all 12 months with seasonal weighting.",
      },
      {
        term: "Tilt & Azimuth",
        meaning:
          "The angle of the solar panels relative to horizontal and compass orientation. Near the equator, 10-15 degrees tilt facilitates self-cleaning rainfall runoff.",
      },
      {
        term: "Shading & Soiling",
        meaning:
          "Derating percentage applied to account for nearby buildings, dust, trees, and environmental accumulation.",
      },
    ],
    proTip:
      "In East Africa, equatorial solar yields peak between January and March, dipping slightly during the July cloudy season. Designing for August guarantees year-round resilience.",
    suggestedPrompt: "How does seasonal solar insolation vary across Kenya and East Africa throughout the year?",
  },
  {
    id: "energy-needs",
    category: "Energy Needs",
    title: "Energy Needs & EV Fleet Charging",
    badge: "Input",
    summary:
      "Models the site's electrical consumption profile across all 24 hours of the day, separating daytime facility baseload from night-time charging demands.",
    definitions: [
      {
        term: "Baseload (kWh/day)",
        meaning:
          "Constant facility consumption from lighting, refrigeration, pumping, offices, and standing electrical equipment.",
      },
      {
        term: "Peak Charging Windows",
        meaning:
          "Concentrated hours when electric fleets (e.g. 2-wheelers, delivery vans, or buses) plug in to charge simultaneously.",
      },
      {
        term: "Interval Data (CSV)",
        meaning:
          "High-resolution smart meter recordings uploaded to reflect actual historical consumption patterns, adjusted for local UTC offset.",
      },
    ],
    proTip:
      "Fleet operations that charge overnight can leverage reduced off-peak tariffs (e.g. KPLC e-mobility schedule) to dramatically lower operational costs.",
    suggestedPrompt: "What is the best charging schedule strategy to minimize utility electricity costs?",
  },
  {
    id: "grid-tariffs",
    category: "Grid & Tariffs",
    title: "Grid Reliability & Utility Tariffs",
    badge: "Economics",
    summary:
      "Captures utility billing rates, Time-of-Use (TOU) day/night price differentials, monthly demand charges, and grid outage simulations.",
    definitions: [
      {
        term: "Off-Peak vs. Peak Rates",
        meaning:
          "Lower utility tariff applied during night hours (e.g. 22:00 to 06:00) versus higher rates during daytime commercial hours (06:00 to 22:00).",
      },
      {
        term: "Demand Charge (kVA/kW)",
        meaning:
          "Monthly fee based on the highest 15-minute average power demand recorded during the billing cycle.",
      },
      {
        term: "Pass-Through Levies",
        meaning:
          "Statutory utility adjustments including Fuel Cost Charge (FCC), Forex Fluctuations (FERFA), Inflation (INFA), Rural Electrification (REP), and VAT.",
      },
      {
        term: "Outage Duration & Backup",
        meaning:
          "Simulated grid failure hours. In islanded microgrid mode, critical loads run strictly from solar generation and battery reserves.",
      },
    ],
    proTip:
      "Use the 'All-In Billed' mode in the Regional Tariff Inspector to verify utility bills with full taxes, levies, and statutory fuel charges included.",
    suggestedPrompt: "Explain how Kenya Power e-mobility TOU tariffs compare with standard commercial C&I tariffs.",
  },
  {
    id: "system-equipment",
    category: "Equipment",
    title: "Equipment Sizing (Solar, Inverters & Storage)",
    badge: "Equipment",
    summary:
      "Configures the technical equipment capacity: photovoltaic solar generation, power conversion inverters, and battery energy storage.",
    definitions: [
      {
        term: "Solar Array (kWp)",
        meaning:
          "Total rated DC power output of the photovoltaic modules under standard test conditions (STC).",
      },
      {
        term: "Inverter Capacity (kW)",
        meaning:
          "Maximum AC output power delivered to loads or the grid. Governs peak instantaneous demand delivery.",
      },
      {
        term: "BESS Storage (kWh)",
        meaning:
          "Battery Energy Storage System rated capacity. Stores daytime surplus solar energy for evening and night dispatch.",
      },
      {
        term: "Depth of Discharge (DoD)",
        meaning:
          "The percentage of battery capacity safely discharged during each cycle (typically 80-90% for modern Lithium LFP cells).",
      },
      {
        term: "Roundtrip Efficiency",
        meaning:
          "AC-to-battery-to-AC efficiency, accounting for electrochemical losses, inverter conversion, and thermal management (typically 88-92%).",
      },
    ],
    proTip:
      "A DC-to-AC oversizing ratio of 1.15 to 1.25 maximizes inverter utilization during morning and late afternoon hours without significant clipping.",
    suggestedPrompt: "How do I choose the optimal inverter-to-battery ratio for a commercial microgrid?",
  },
  {
    id: "financials-roi",
    category: "Financials",
    title: "Financial Analysis & Return on Investment",
    badge: "Economics",
    summary:
      "Evaluates capital expenditure (CAPEX), recurring maintenance (OPEX), project payback horizons, and lifetime discounted net cashflows.",
    definitions: [
      {
        term: "Initial CAPEX",
        meaning:
          "Total turnkey investment covering PV modules, inverters, racking, battery storage, balance of plant (BOS), and EPC installation.",
      },
      {
        term: "Simple Payback Period",
        meaning:
          "The number of years required for cumulative net electricity savings to match the initial capital expenditure.",
      },
      {
        term: "Net Present Value (NPV)",
        meaning:
          "The discounted monetary value of all future operational cash savings minus capital and scheduled replacement costs.",
      },
      {
        term: "Equipment Replacements",
        meaning:
          "Budgeted mid-life capital overhauls, typically scheduling inverter replacement around Year 10-12 and battery augmentation.",
      },
    ],
    proTip:
      "Always include recurring maintenance and insurance (1-2% of CAPEX annually) to guarantee bankable financial modeling.",
    suggestedPrompt: "How is Levelized Cost of Electricity (LCOE) calculated and how does battery degradation impact it?",
  },
  {
    id: "dispatch-simulation",
    category: "Simulation",
    title: "24-Hour Energy Dispatch & Flow",
    badge: "Engineering",
    summary:
      "The core simulation engine resolves power balance every hour: direct solar use, battery charging, battery discharge, grid import, and export.",
    definitions: [
      {
        term: "Solar Self-Consumption",
        meaning:
          "Fraction of solar electricity consumed directly on-site by daytime loads or stored in the battery without export.",
      },
      {
        term: "Grid Avoidance",
        meaning:
          "Total kilowatt-hours of expensive utility grid power replaced by on-site clean solar and battery dispatch.",
      },
      {
        term: "State-of-Charge (SoC)",
        meaning:
          "The remaining stored energy percentage in the battery bank. Verified at every interval to ensure depth-of-discharge boundaries are respected.",
      },
    ],
    proTip:
      "Zero unserved energy indicates a 100% resilient system design capable of satisfying all load demands without blackout risk.",
    suggestedPrompt: "Why does the battery prioritize discharging during peak commercial tariff hours instead of flat baseload?",
  },
  {
    id: "proposals-rfqs",
    category: "Proposals & RFQs",
    title: "Client Proposals & Supplier RFQs",
    badge: "Commercial",
    summary:
      "Generates commercial-grade customer proposals and transparent Bill of Materials (BOM) quotations ready for procurement on StimaPulse Exchange.",
    definitions: [
      {
        term: "Itemized Breakdown",
        meaning:
          "Transparent equipment, engineering, balance of plant, logistics, and installation cost categories without hidden margins.",
      },
      {
        term: "Supplier Request for Quote (RFQ)",
        meaning:
          "Standardized specification package dispatched to pre-qualified regional solar and battery suppliers for competitive bidding.",
      },
    ],
    proTip:
      "Client proposals automatically format with your organization branding and hide internal reproducibility codes for a clean presentation.",
    suggestedPrompt: "What are the standard warranty periods expected from Tier-1 inverter and battery manufacturers in East Africa?",
  },
  {
    id: "engineering-evidence",
    category: "Audits & Evidence",
    title: "Engineering Evidence & External Reference Checks",
    badge: "Engineering",
    summary:
      "Cross-checks annual simulation output against external modeling tools (such as PVsyst, Helioscope, or SAM) to identify boundary variances.",
    definitions: [
      {
        term: "Monthly Variance (%)",
        meaning:
          "Percentage discrepancy between StimaPulse annual engine results and external third-party simulations.",
      },
      {
        term: "Energy Boundaries",
        meaning:
          "Aligning measurement points: AC inverter output vs. DC array generation vs. post-battery customer meter delivery.",
      },
    ],
    proTip:
      "When comparing with PVsyst, ensure solar generation corresponds to AC inverter output prior to battery charging losses.",
    suggestedPrompt: "What are the main causes of variance when comparing StimaPulse results with PVsyst reports?",
  },
];

const CATEGORIES = ["All", "Site & Solar", "Energy Needs", "Grid & Tariffs", "Equipment", "Financials", "Simulation", "Commercial", "Audits & Evidence"];

export function WorkspaceHelpGuide() {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const handleOpen = () => {
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const filteredSections = useMemo(() => {
    const q = search.toLowerCase().trim();
    return HELP_SECTIONS.filter((s) => {
      const matchesCat = activeCategory === "All" || s.category === activeCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.proTip.toLowerCase().includes(q) ||
        s.definitions.some((d) => d.term.toLowerCase().includes(q) || d.meaning.toLowerCase().includes(q))
      );
    });
  }, [search, activeCategory]);

  const handleAskAi = (prompt: string) => {
    handleClose();
    // Dispatch custom event to trigger AssistantWidget if available
    window.dispatchEvent(
      new CustomEvent("safari-ai-ask", {
        detail: { query: prompt },
      }),
    );
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.helpTrigger}
        onClick={handleOpen}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label="Open Workspace Help Guide and Section Explanations"
        title="Explore explanations of inputs, outputs, and system sections"
      >
        <span className={styles.helpIconCircle}>?</span>
        <span>Field Guide</span>
      </button>

      {isOpen && (
        <>
          <div className={styles.backdrop} onClick={handleClose} aria-hidden="true" />
          <div
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <header className={styles.drawerHeader}>
              <div className={styles.drawerHeaderTitle}>
                <span className={styles.helpIconCircle}>?</span>
                <div>
                  <h2 id={titleId}>StimaPulse Field Guide</h2>
                  <small>System Knowledge Base</small>
                </div>
              </div>
              <button
                type="button"
                className={styles.closeButton}
                onClick={handleClose}
                aria-label="Close Field Guide"
              >
                ×
              </button>
            </header>

            <div className={styles.searchBar}>
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Search inputs, tariffs, battery sizing, financial metrics..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className={styles.categoryChips} role="tablist" aria-label="Help categories">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`${styles.chip} ${activeCategory === cat ? styles.chipActive : ""}`}
                  onClick={() => setActiveCategory(cat)}
                  role="tab"
                  aria-selected={activeCategory === cat}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className={styles.drawerBody}>
              {filteredSections.length === 0 ? (
                <div className={styles.emptySearch}>
                  <p>No help topics matching &quot;{search}&quot;.</p>
                  <button
                    type="button"
                    className={styles.askAiButton}
                    onClick={() => handleAskAi(`Can you explain: ${search}?`)}
                  >
                    Ask StimaPulse AI instead →
                  </button>
                </div>
              ) : (
                filteredSections.map((sec) => (
                  <details key={sec.id} className={styles.sectionCard}>
                    <summary className={styles.sectionSummary}>
                      <span className={styles.sectionSummaryText}>{sec.title}</span>
                      <span className={styles.sectionSummaryMeta}>
                        <span className={styles.sectionBadge}>{sec.badge}</span>
                        <span className={styles.chevron} aria-hidden="true" />
                      </span>
                    </summary>
                    <div className={styles.sectionContent}>
                      <p className={styles.sectionOverview}>{sec.summary}</p>
                      <div className={styles.itemDefinitions}>
                        {sec.definitions.map((d) => (
                          <div key={d.term} className={styles.definitionRow}>
                            <span className={styles.term}>{d.term}</span>
                            <span className={styles.meaning}>{d.meaning}</span>
                          </div>
                        ))}
                      </div>
                      <div className={styles.proTip}>
                        <strong>Engineering Note:</strong> {sec.proTip}
                      </div>
                      <button
                        type="button"
                        className={styles.askAiButton}
                        onClick={() => handleAskAi(sec.suggestedPrompt)}
                        title="Ask the AI Assistant for detailed clarification"
                      >
                        <span>⚡ Ask AI: &quot;{sec.suggestedPrompt.slice(0, 45)}...&quot;</span>
                      </button>
                    </div>
                  </details>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
