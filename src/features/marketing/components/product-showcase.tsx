"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "@/features/marketing/home-open.module.css";

const TABS = [
  {
    id: "studio",
    label: "Design Studio",
    tag: "Satellite & Sizing",
    title: "Draw your roof, shape the load curve, and size equipment live.",
    description:
      "Trace rooftop polygons on satellite imagery, load 24-hour commercial profiles, select verified panels, inverters, and batteries, and inspect live payback as you edit.",
    image: "/visuals/shots/system.jpg",
    alt: "StimaPulse Design Studio showing system sizing, equipment selection, and live financial indicators",
    href: "/workspace/studio",
    cta: "Open Design Studio",
  },
  {
    id: "results",
    label: "Engineering Results",
    tag: "Full-Year Simulation",
    title: "Hourly energy balance, tariff breakdown, and engineering evidence.",
    description:
      "Inspect solar yield, battery state-of-charge, grid import, generator runtime, and sensitivity charts built on gazetted KPLC tariffs and NASA POWER irradiance.",
    image: "/visuals/shots/results.jpg",
    alt: "StimaPulse engineering results dashboard with monthly energy charts and financial breakdown",
    href: "/how-it-works",
    cta: "Explore methodology",
  },
  {
    id: "proposal",
    label: "Client Proposals",
    tag: "Web, PDF, Word & Excel",
    title: "Generate branded board-ready proposals and turnkey BoQs for free.",
    description:
      "Every export is unlocked: share a live web link, WhatsApp summary, branded PDF and Word (.docx) proposal, Excel workbook, CSV datasets, and vector Single-Line Diagram.",
    image: "/visuals/shots/proposal.jpg",
    alt: "StimaPulse client-facing solar proposal with executive KPIs, charts, and Bill of Quantities",
    href: "/deliverables",
    cta: "See deliverables",
  },
  {
    id: "workspace",
    label: "Projects & Decisions",
    tag: "Portfolio & Finance",
    title: "Compare options side-by-side and model Cash, Loan, Lease, or PPA.",
    description:
      "Organize projects by customer, run multi-objective optimization studies, track equipment pricing, and evaluate financing structures across your entire portfolio.",
    image: "/visuals/shots/home.jpg",
    alt: "StimaPulse workspace overview with active solar projects and quick launchers",
    href: "/auth/register",
    cta: "Create free workspace",
  },
] as const;

export function ProductShowcase() {
  const [activeId, setActiveId] = useState<(typeof TABS)[number]["id"]>("studio");
  const active = TABS.find((tab) => tab.id === activeId) ?? TABS[0];

  return (
    <div className={styles.showcaseWrap}>
      <div className={styles.showcaseTabs} role="tablist" aria-label="StimaPulse capabilities">
        {TABS.map((tab) => {
          const isSelected = tab.id === active.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={isSelected ? `${styles.showcaseTab} ${styles.showcaseTabActive}` : styles.showcaseTab}
              onClick={() => setActiveId(tab.id)}
            >
              <span className={styles.showcaseTabTag}>{tab.tag}</span>
              <strong>{tab.label}</strong>
            </button>
          );
        })}
      </div>

      <div className={styles.showcaseStage} role="tabpanel">
        <div className={styles.showcaseCopy}>
          <span className={styles.showcasePill}>{active.tag}</span>
          <h3>{active.title}</h3>
          <p>{active.description}</p>
          <Link className={styles.showcaseCta} href={active.href}>
            {active.cta} <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className={styles.browserFrame}>
          <div className={styles.browserBar} aria-hidden="true">
            <span />
            <span />
            <span />
            <small>stimapulse.app / {active.id}</small>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={active.image}
            alt={active.alt}
            className={styles.showcaseImg}
            loading="lazy"
          />
        </div>
      </div>
    </div>
  );
}
