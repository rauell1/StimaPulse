"use client";

import { useState } from "react";
import { LogoMark } from "@/features/brand/logo";
import styles from "@/features/marketing/home-open.module.css";

interface HomeFilmPlayerProps {
  summary: string;
}

function startPlayback(video: HTMLVideoElement | null) {
  if (!video) return;
  video.focus();
  video.play().catch(() => {
    video.muted = true;
    video.play().catch(() => {});
  });
}

export function HomeFilmPlayer({ summary }: HomeFilmPlayerProps) {
  const [playing, setPlaying] = useState(false);

  if (playing) {
    return (
      <video
        ref={startPlayback}
        className={styles.film}
        controls
        playsInline
        poster="/visuals/video/stimapulse-film-poster.jpg"
        aria-label="StimaPulse in 37 seconds: from an electricity bill to a solar proposal"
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
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/visuals/video/stimapulse-film-poster.jpg"
        alt=""
        className={styles.filmPoster}
        loading="lazy"
      />
      <span className={styles.filmScrim} aria-hidden="true" />
      <span className={styles.filmOverlay}>
        <span className={styles.filmTop}>
          <span className={styles.filmBrand}>
            <LogoMark size={16} stroke="#34d399" />
            <span>StimaPulse Walkthrough</span>
          </span>
          <span className={styles.filmDuration}>0:37 · Captioned</span>
        </span>
        <span className={styles.filmPlayBtn} aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <polygon points="8,5 20,12 8,19" />
          </svg>
        </span>
        <span className={styles.filmCaption}>
          <strong>Watch the 37-second tour</strong>
          <small>{summary}</small>
        </span>
      </span>
    </button>
  );
}
