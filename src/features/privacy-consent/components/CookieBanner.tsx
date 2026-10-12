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

  const themeClasses = {
    brand: "bg-[#0c131d]/95 text-slate-100 border-amber-500/30 backdrop-blur-xl shadow-2xl shadow-black/50",
    dark: "bg-slate-900 text-slate-100 border-slate-700/60 shadow-2xl shadow-black/40",
    light: "bg-white text-slate-800 border-slate-200 shadow-xl shadow-slate-300/40",
    glassmorphism: "bg-slate-950/80 text-white border-white/20 backdrop-blur-2xl shadow-2xl shadow-indigo-950/50",
  }[theme];

  return (
    <aside
      ref={banner}
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocusCapture={() => setInteracting(true)}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}
      className={`fixed bottom-24 left-4 right-4 md:bottom-6 md:left-auto md:right-6 md:max-w-xl z-50 p-6 rounded-2xl border ${themeClasses} transition-all duration-300 animate-in fade-in slide-in-from-bottom-6`}
      role="dialog"
      aria-labelledby="cookie-banner-title"
      aria-describedby="cookie-banner-desc"
    >
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <h2 id="cookie-banner-title" className="text-base font-semibold tracking-tight whitespace-nowrap">
            {t.bannerTitle}
          </h2>
          <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 whitespace-nowrap">
            {region === "EU" ? "EU GDPR Opt-In" : region === "US-CA" ? "CCPA / CPRA" : "Global Privacy"}
          </span>
        </div>

        {/* 35 Language Selector */}
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
          className="text-xs bg-slate-800/80 border border-slate-700 text-slate-200 rounded-lg px-2 py-1 outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer max-w-full sm:max-w-[150px]"
          aria-label="Select Language"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.nativeName} ({lang.name})
            </option>
          ))}
        </select>
      </div>

      <p id="cookie-banner-desc" className="text-xs text-slate-300 leading-relaxed mb-4">
        {t.bannerDescription}{" "}
        <Link href="/privacy" className="underline hover:text-amber-400 transition-colors font-medium">
          {t.privacyPolicy}
        </Link>{" "}
        &amp;{" "}
        <Link href="/cookie-policy" className="underline hover:text-amber-400 transition-colors font-medium">
          {t.cookiePolicy}
        </Link>.
      </p>

      {/* CCPA Specific Direct Opt-Out Toggle */}
      {region === "US-CA" && (
        <div className="mb-4 p-3 bg-amber-950/40 border border-amber-500/30 rounded-xl flex items-center justify-between text-xs">
          <span className="text-amber-200 font-medium">{t.ccpaDoNotSell}</span>
          <button
            type="button"
            onClick={() => toggleCcpaOptOut(!ccpaOptOut)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
              ccpaOptOut
                ? "bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {ccpaOptOut ? "Opted Out" : "Opt Out"}
          </button>
        </div>
      )}

      {/* Banner Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
        <button
          type="button"
          onClick={acceptAll}
          className="flex-1 min-w-[120px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-md shadow-amber-500/20 hover:scale-[1.02] active:scale-[0.98]"
        >
          {t.acceptAll}
        </button>

        <button
          type="button"
          onClick={rejectAll}
          className="flex-1 min-w-[120px] px-4 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 text-slate-200 font-medium text-xs border border-slate-700/80 transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          {t.rejectAll}
        </button>

        <button
          type="button"
          onClick={openPreferenceCenter}
          className="px-4 py-2.5 rounded-xl bg-slate-900/60 hover:bg-slate-800 text-amber-300 font-medium text-xs border border-amber-500/30 transition-all"
        >
          {t.customize}
        </button>
      </div>
    </aside>
  );
}
