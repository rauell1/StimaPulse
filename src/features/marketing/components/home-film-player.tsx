"use client";

import { useState } from "react";
import { LogoMark } from "@/features/brand/logo";
import styles from "@/features/marketing/home-calm.module.css";

interface HomeFilmPlayerProps {
  billLabel: string;
  pvLabel: string;
  batteryLabel: string;
  savingsLabel: string;
}

function startPlayback(video: HTMLVideoElement | null) {
  if (!video) return;
  video.focus();
  video.play().catch(() => {
    video.muted = true;
    video.play().catch(() => {});
  });
}

/**
 * Light branded video preview that stays synced with the homepage's live
 * sample calculation and mounts the 37-second film only when clicked.
 */
export function HomeFilmPlayer({
  billLabel,
  pvLabel,
  batteryLabel,
  savingsLabel,
}: HomeFilmPlayerProps) {
  const [playing, setPlaying] = useState(false);

  if (playing) {
    return (
      <video
        ref={startPlayback}
        className={styles.film}
        controls
        playsInline
        poster="/visuals/video/stimapulse-film-poster.jpg"
        aria-label="StimaPulse in 37 seconds: from an electricity bill to supplier quotes"
      >
        <source src="/visuals/video/stimapulse-film.webm" type="video/webm" />
        <source src="/visuals/video/stimapulse-film.mp4" type="video/mp4" />
        <track kind="captions" src="/visuals/video/stimapulse-film.en.vtt" srcLang="en" label="English" default />
      </video>
    );
  }

  return (
    <button
      type="button"
      className={styles.filmPreview}
      onClick={() => setPlaying(true)}
      aria-label="Play 37-second StimaPulse walkthrough video"
    >
      <span className={styles.filmPreviewTop}>
        <span className={styles.filmBrand}>
          <LogoMark size={16} />
          <span>StimaPulse</span>
        </span>
        <span className={styles.filmBillChip}>{billLabel}</span>
      </span>

      <span className={styles.filmPreviewBody}>
        <span className={styles.filmPlayCircle} aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <polygon points="8,5 20,12 8,19" />
          </svg>
        </span>
        <span className={styles.filmMetrics}>
          <span>
            <small>Solar</small>
            <strong>{pvLabel}</strong>
          </span>
          <span>
            <small>Backup</small>
            <strong>{batteryLabel}</strong>
          </span>
          <span data-accent="saving">
            <small>Monthly saving</small>
            <strong>{savingsLabel}</strong>
          </span>
        </span>
      </span>

      <span className={styles.filmPreviewFoot}>
        <span>Watch 37-second walkthrough</span>
        <span>0:37 · Captioned</span>
      </span>
    </button>
  );
}
