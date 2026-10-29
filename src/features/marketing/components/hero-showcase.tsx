"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "../home.module.css";

type TabId = "video" | "studio" | "proposal" | "quotes" | "estimate";

const TABS: { id: TabId; label: string; badge: string }[] = [
  { id: "video", label: "Film", badge: "Live tour" },
  { id: "studio", label: "Studio", badge: "Interactive" },
  { id: "proposal", label: "Proposal", badge: "Deliverable" },
  { id: "quotes", label: "Quotes", badge: "Decision tool" },
  { id: "estimate", label: "Estimate", badge: "First look" },
];

// The brand film from marketing/ (16:9 cut). Captions follow the voiceover script.
const VIDEO_SRC = "/visuals/video/stimapulse-film.mp4";
// For browsers without H.264, such as some open-source Chromium builds.
const VIDEO_WEBM = "/visuals/video/stimapulse-film.webm";
const VIDEO_POSTER = "/visuals/video/stimapulse-film-poster.jpg";
const VIDEO_CAPTIONS = "/visuals/video/stimapulse-film.en.vtt";

function startFilm(video: HTMLVideoElement | null) {
  if (!video) return;
  video.focus();
  video.play().catch(() => {
    video.muted = true;
    video.play().catch(() => {});
  });
}

export function HeroShowcase() {
  const [activeTab, setActiveTab] = useState<TabId>("video");
  // The poster and play button show until asked, so the 3 MB video never downloads on its own.
  const [playing, setPlaying] = useState(false);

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
              onClick={() => { setActiveTab(tab.id); setPlaying(false); }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className={styles.showcaseContent}>
        {activeTab === "video" && (
          <div className={styles.videoFrame}>
            {playing ? (
              // The film has a voiceover. It mounts from the play click, so browsers allow sound;
              // if one still refuses, it plays muted rather than not at all.
              <video
                ref={startFilm}
                poster={VIDEO_POSTER}
                controls
                playsInline
                aria-label="37-second StimaPulse film, with voiceover"
              >
                <source src={VIDEO_SRC} type="video/mp4" />
                <source src={VIDEO_WEBM} type="video/webm" />
                <track src={VIDEO_CAPTIONS} kind="captions" srcLang="en" label="English" />
                Your browser does not support the video tag.
              </video>
            ) : (
              <button type="button" className={styles.videoPlay} onClick={() => setPlaying(true)}>
                <Image src={VIDEO_POSTER} alt="" fill sizes="(max-width: 860px) 100vw, 560px" />
                <span className={styles.videoPlayIcon} aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="28" height="28"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>
                </span>
                <span className={styles.videoPlayLabel}>Play the film <span aria-hidden="true">·</span> 0:37</span>
              </button>
            )}
            <div className={styles.videoMeta}>
              <span>37-second film: from your bill to supplier quotes</span>
              <a href={VIDEO_SRC} target="_blank" rel="noopener noreferrer" className={styles.videoFullLink}>
                Watch full size
              </a>
            </div>
          </div>
        )}

        {activeTab === "studio" && (
          <div className={styles.screenshotFrame}>
            <div className={styles.browserBar}>
              <div className={styles.browserDots} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span className={styles.browserUrl}>stimapulse.com/workspace/studio</span>
            </div>
            <div className={styles.studioHeroPreview}>
              <div className={styles.studioPreviewMap}>
                <div className={styles.studioMapMockHeader}>
                  <strong>Interactive Rooftop Designer</strong>
                  <span>Automatic Setback Envelopes (70% roof / 50% ground)</span>
                </div>
                <div className={styles.studioMapMockCanvas}>
                  <div className={styles.studioMockPolygon}>
                    <span className={styles.studioMockLabel}>Rooftop Solar: 52 kWp</span>
                    <span className={styles.studioMockSublabel}>84 × Jinko 620W Bifacial TOPCon</span>
                  </div>
                </div>
              </div>
              <div className={styles.studioPreviewSidebar}>
                <div className={styles.studioPreviewCard}>
                  <small>Quick Quote Estimate</small>
                  <strong>KES 4,850,000</strong>
                  <span>Inc. 16% VAT & installation</span>
                </div>
                <div className={styles.studioPreviewCard}>
                  <small>Payback Period</small>
                  <strong>3.8 years</strong>
                  <span>KES 1,280,000 / yr savings</span>
                </div>
                <Link href="/workspace/studio" className={styles.jumpLink}>
                  Open Visual Studio →
                </Link>
              </div>
            </div>
            <div className={styles.screenshotMeta}>
              <strong>Visual Design Studio & Quick Quote</strong>
              <span>Satellite rooftop drawing · Live catalogue pricing · Single-line diagram</span>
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
