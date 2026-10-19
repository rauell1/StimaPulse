"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";
import { SUPPORTED_LANGUAGES } from "../config/i18n-translations";
import type { SupportedLanguage } from "../types/consent";

export function CookieBanner() {
  const {
    isBannerVisible,
    isPreferenceCenterOpen,
    dismissBanner,
    region,
    theme,
    language,
    t,
    acceptAll,
    rejectAll,
    openPreferenceCenter,
    setLanguage,
    ccpaOptOut,
    toggleCcpaOptOut,
  } = usePrivacyConsent();

  const banner = useRef<HTMLElement>(null);
  const [interacting, setInteracting] = useState(false);
  useEffect(() => {
    if (!isBannerVisible || isPreferenceCenterOpen || interacting) return;
    const timer = window.setTimeout(() => {
      if (!banner.current?.contains(document.activeElement)) dismissBanner();
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [isBannerVisible, isPreferenceCenterOpen, interacting, dismissBanner]);

  if (!isBannerVisible) return null;

  // Light themes use the site's surface; dark themes use the dark green panel, which stays dark in both colour schemes.
  const night = theme === "dark" || theme === "glassmorphism";
  const tone = night
    ? {
        panel: "bg-[var(--panel)] text-[#f5f4ed] border-white/15 shadow-[0_12px_32px_#0000003d]",
        body: "text-white/75",
        link: "text-[var(--acid)] hover:text-white",
        badge: "bg-white/10 text-[var(--acid)] border-white/15",
        field: "bg-white/10 border-white/20 text-[#f5f4ed]",
        secondary: "bg-transparent text-[#f5f4ed] border-white/30 hover:bg-white/10",
        tertiary: "text-[var(--acid)] hover:text-white",
        rule: "border-white/15",
      }
    : {
        panel: "bg-[var(--surface)] text-[var(--ink)] border-[var(--line)] shadow-[var(--shadow-card)]",
        body: "text-[var(--muted)]",
        link: "text-[var(--moss)] hover:text-[var(--ink)]",
        badge: "bg-[var(--soft)] text-[var(--moss)] border-[var(--line)]",
        field: "bg-[var(--surface-muted)] border-[var(--line-strong)] text-[var(--ink)]",
        secondary: "bg-[var(--surface)] text-[var(--ink)] border-[var(--line-input)] hover:bg-[var(--surface-muted)]",
        tertiary: "text-[var(--moss)] hover:text-[var(--ink)]",
        rule: "border-[var(--line)]",
      };

  return (
    <aside
      ref={banner}
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocusCapture={() => setInteracting(true)}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}
      className={`cookie-banner-panel fixed inset-x-0 bottom-0 md:inset-x-auto md:bottom-4 md:left-1/2 md:w-[min(960px,calc(100%-48px))] md:-translate-x-1/2 z-50 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:p-5 rounded-t-[var(--radius-md)] md:rounded-[var(--radius-md)] border border-b-0 md:border-b ${tone.panel} transition-all duration-300 animate-in fade-in slide-in-from-bottom-6 motion-reduce:animate-none`}
      role="dialog"
      aria-labelledby="cookie-banner-title"
      aria-describedby="cookie-banner-desc"
    >
      <div className="flex items-center justify-between gap-3 mb-1.5 md:mb-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-2 w-2 rounded-full bg-[var(--acid)] ring-4 ring-[var(--acid)]/25 shrink-0" />
          <h2 id="cookie-banner-title" className="text-sm! font-bold! tracking-tight whitespace-nowrap">
            {t.bannerTitle}
          </h2>
          <span className={`hidden sm:inline text-[9px] font-extrabold! uppercase tracking-[0.12em] px-2 py-0.5 rounded-full border whitespace-nowrap ${tone.badge}`}>
            {region === "EU" ? "EU GDPR Opt-In" : region === "US-CA" ? "CCPA / CPRA" : "Global Privacy"}
          </span>
        </div>

        {/* 35 Language Selector */}
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
          className={`shrink-0 text-xs! border rounded-[var(--radius-sm)] px-2 py-1 outline-none focus:ring-2 focus:ring-[var(--moss)] cursor-pointer max-w-[9rem] sm:max-w-[150px] ${tone.field}`}
          aria-label="Select Language"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.nativeName === lang.name ? lang.name : `${lang.nativeName} (${lang.name})`}
            </option>
          ))}
        </select>
      </div>

      <p id="cookie-banner-desc" className={`text-xs! leading-relaxed text-left! mb-3 md:mb-4 ${tone.body}`}>
        {t.bannerDescription}{" "}
        <Link href="/privacy" className={`underline underline-offset-2 transition-colors font-semibold! ${tone.link}`}>
          {t.privacyPolicy}
        </Link>{" "}
        &amp;{" "}
        <Link href="/cookie-policy" className={`underline underline-offset-2 transition-colors font-semibold! ${tone.link}`}>
          {t.cookiePolicy}
        </Link>.{" "}
        {/* On small screens the customize action sits inline so the actions fit on one row. */}
        <button
          type="button"
          onClick={openPreferenceCenter}
          className={`md:hidden underline underline-offset-2 transition-colors font-semibold! ${tone.tertiary}`}
        >
          {t.customize}
        </button>
      </p>

      {/* CCPA Specific Direct Opt-Out Toggle */}
      {region === "US-CA" && (
        <div className="mb-3 md:mb-4 p-3 bg-[var(--warning-surface)] border border-[light-dark(#e4dcb8,#5a4f2a)] rounded-[var(--radius-sm)] flex items-center justify-between gap-3 text-xs!">
          <span className="text-[var(--warning)] font-semibold!">{t.ccpaDoNotSell}</span>
          <button
            type="button"
            onClick={() => toggleCcpaOptOut(!ccpaOptOut)}
            className={`px-3 py-1 rounded-[var(--radius-sm)] text-xs! font-bold! border transition-colors ${
              ccpaOptOut
                ? "bg-[var(--panel)] text-white border-[var(--panel)]"
                : "bg-[var(--surface)] text-[var(--ink)] border-[var(--line-input)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            {ccpaOptOut ? "Opted Out" : "Opt Out"}
          </button>
        </div>
      )}

      {/* Banner Actions */}
      <div className={`grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center md:pt-3 md:border-t ${tone.rule}`}>
        <button
          type="button"
          onClick={acceptAll}
          className="md:flex-1 md:min-w-[120px] min-h-[44px] px-3 md:px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--acid)] hover:brightness-95 text-[var(--on-acid)] font-extrabold! text-xs! transition"
        >
          {t.acceptAll}
        </button>

        <button
          type="button"
          onClick={rejectAll}
          className={`md:flex-1 md:min-w-[120px] min-h-[44px] px-3 md:px-4 py-2.5 rounded-[var(--radius-sm)] font-bold! text-xs! border transition-colors ${tone.secondary}`}
        >
          {t.rejectAll}
        </button>

        <button
          type="button"
          onClick={openPreferenceCenter}
          className={`hidden md:inline-flex md:items-center min-h-[44px] px-3 py-2.5 font-bold! text-xs! underline underline-offset-4 transition-colors ${tone.tertiary}`}
        >
          {t.customize}
        </button>
      </div>
    </aside>
  );
}
