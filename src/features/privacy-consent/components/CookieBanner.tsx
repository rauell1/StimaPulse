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
    brand: "bg-(--ink) text-(--paper) border-(--acid)/30 shadow-2xl shadow-black/30",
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
          <span className="flex h-2.5 w-2.5 rounded-full bg-(--acid) shrink-0" />
          <h2 id="cookie-banner-title" className="text-base font-semibold tracking-tight whitespace-nowrap">
            {t.bannerTitle}
          </h2>
          <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-(--acid)/15 text-(--acid) border border-(--acid)/30 whitespace-nowrap">
            {region === "EU" ? "EU GDPR Opt-In" : region === "US-CA" ? "CCPA / CPRA" : "Global Privacy"}
          </span>
        </div>

        {/* 35 Language Selector */}
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
          className="text-xs bg-white/10 border border-white/20 text-(--paper) rounded-lg px-2 py-1 outline-none focus:ring-1 focus:ring-(--acid) cursor-pointer max-w-full sm:max-w-[150px]"
          aria-label="Select Language"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.nativeName} ({lang.name})
            </option>
          ))}
        </select>
      </div>

      <p id="cookie-banner-desc" className="text-xs text-(--paper)/85 leading-relaxed mb-4">
        {t.bannerDescription}{" "}
        <Link href="/privacy" className="underline hover:text-(--acid) transition-colors font-medium">
          {t.privacyPolicy}
        </Link>{" "}
        &amp;{" "}
        <Link href="/cookie-policy" className="underline hover:text-(--acid) transition-colors font-medium">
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
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
        <button
          type="button"
          onClick={acceptAll}
          className="flex-1 min-w-[120px] px-4 py-2.5 rounded-xl bg-(--acid) hover:brightness-95 text-(--ink) font-semibold text-xs transition-all"
        >
          {t.acceptAll}
        </button>

        <button
          type="button"
          onClick={rejectAll}
          className="flex-1 min-w-[120px] px-4 py-2.5 rounded-xl bg-transparent hover:bg-white/10 text-(--paper) font-medium text-xs border border-white/30 transition-all"
        >
          {t.rejectAll}
        </button>

        <button
          type="button"
          onClick={openPreferenceCenter}
          className="px-4 py-2.5 rounded-xl bg-transparent hover:bg-white/10 text-(--acid) font-medium text-xs border border-(--acid)/40 transition-all"
        >
          {t.customize}
        </button>
      </div>
    </aside>
  );
}
