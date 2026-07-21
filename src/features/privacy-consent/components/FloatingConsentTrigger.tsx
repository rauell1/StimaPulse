"use client";

import React from "react";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";

export function FloatingConsentTrigger() {
  const { openPreferenceCenter, hasConsented, isBannerVisible } = usePrivacyConsent();

  // Show floating badge if user has already made a choice and the initial banner is closed
  if (!hasConsented || isBannerVisible) return null;

  return (
    <button
      type="button"
      onClick={openPreferenceCenter}
      aria-label="Cookie Preferences"
      title="Manage Cookie Preferences & Privacy Rights"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900/90 text-amber-300 border border-amber-500/30 text-xs font-semibold shadow-lg shadow-black/40 hover:bg-slate-800 hover:scale-105 transition-all backdrop-blur-md"
    >
      <span className="text-sm">🍪</span>
      <span className="hidden sm:inline">Cookie Settings</span>
    </button>
  );
}
