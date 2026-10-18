"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "../home.module.css";

type TabId = "video" | "proposal" | "quotes" | "estimate";

const TABS: { id: TabId; label: string; badge: string }[] = [
  { id: "video", label: "Walkthrough", badge: "Live tour" },
  { id: "proposal", label: "Proposal", badge: "Deliverable" },
  { id: "quotes", label: "Quotes", badge: "Decision tool" },
  { id: "estimate", label: "Estimate", badge: "First look" },
];

export function HeroShowcase() {
  const [activeTab, setActiveTab] = useState<TabId>("video");

  return (
    <aside className={styles.showcase} aria-label="StimaPulse product showcase">
      <div className={styles.showcaseTop}>
        <span>Interactive product preview</span>
        <strong>Real Kenyan data</strong>
      </div>

      <div className={styles.showcaseTabs} role="tablist" aria-label="Product previews">
        {TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={isSelected ? `${styles.showcaseTab} ${styles.showcaseTabActive}` : styles.showcaseTab}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className={styles.showcaseContent}>
        {activeTab === "video" && (
          <div className={styles.videoFrame}>
            <video
              src="/visuals/video/stimapulse-promo.mp4"
              controls
              playsInline
              preload="metadata"
              poster="/visuals/shots/home.jpg"
              aria-label="24-second StimaPulse product video walkthrough"
            >
              Your browser does not support the video tag.
            </video>
            <div className={styles.videoMeta}>
              <span>24-second walkthrough: from bill to bankable proposal</span>
              <a href="/visuals/video/stimapulse-promo.mp4" target="_blank" rel="noopener noreferrer" className={styles.videoFullLink}>
                Watch full size
              </a>
            </div>
          </div>
        )}

        {activeTab === "proposal" && (
          <div className={styles.screenshotFrame}>
            <div className={styles.browserBar}>
              <div className={styles.browserDots} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span className={styles.browserUrl}>stimapulse.com/proposal/run-4821</span>
            </div>
            <Image
              src="/visuals/shots/proposal.jpg"
              alt="StimaPulse boardroom proposal and bankable financial model"
              width={960}
              height={540}
            />
            <div className={styles.screenshotMeta}>
              <strong>Board-ready engineering and financial report</strong>
              <span>Word and PDF export</span>
            </div>
          </div>
        )}

        {activeTab === "quotes" && (
          <div className={styles.screenshotFrame}>
            <div className={styles.browserBar}>
              <div className={styles.browserDots} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span className={styles.browserUrl}>stimapulse.com/workspace/decisions</span>
            </div>
            <Image
              src="/visuals/shots/procurement.jpg"
              alt="StimaPulse quotes and costs page with a draft supplier quote request and a secure supplier invite"
              width={960}
              height={540}
            />
            <div className={styles.screenshotMeta}>
              <strong>Supplier quote requests</strong>
              <span>A secure link for each supplier</span>
            </div>
          </div>
        )}

        {activeTab === "estimate" && (
          <div className={styles.estimatePreview}>
            <div className={styles.estimatePreviewHead}>
              <h3>Four answers before you speak to a supplier</h3>
              <p>Enter your monthly KPLC bill and see your core numbers in seconds.</p>
            </div>
            <ul className={styles.previewList}>
              <li>
                <strong>Solar size</strong>
                <span>Panels, roof space and inverter</span>
              </li>
              <li>
                <strong>Backup</strong>
                <span>Battery sized for outages you choose</span>
              </li>
              <li>
                <strong>Savings</strong>
                <span>Per month and per year, in KES</span>
              </li>
              <li>
                <strong>Payback</strong>
                <span>Years to recover your capital cost</span>
              </li>
            </ul>
            <div className={styles.estimateAction}>
              <Link href="#estimate" className={styles.jumpLink}>
                Jump to interactive calculator <span aria-hidden="true">↓</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className={styles.showcaseFooter}>
        <span>Reviewed KPLC SC3 and CI1 tariffs</span>
        <span>EPRA fuel prices</span>
        <span>Solar data for 47 counties</span>
      </div>
    </aside>
  );
}
