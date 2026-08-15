"use client";

import { useEffect, useState } from "react";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";

export function FloatingConsentTrigger() {
  const { openPreferenceCenter, hasConsented, isBannerVisible } = usePrivacyConsent();
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (!hasConsented || isBannerVisible) return;
    const timer = window.setTimeout(() => setExpanded(false), 3500);
    return () => window.clearTimeout(timer);
  }, [hasConsented, isBannerVisible]);

  // Show floating badge if user has already made a choice and the initial banner is closed
  if (!hasConsented || isBannerVisible) return null;

  return (
    <button
      type="button"
      onClick={openPreferenceCenter}
      onFocus={() => setExpanded(true)}
      onBlur={() => setExpanded(false)}
      aria-label="Cookie Preferences"
      title="Manage Cookie Preferences & Privacy Rights"
      className="group fixed bottom-4 left-4 z-40 flex h-10 items-center overflow-hidden rounded-full border border-amber-500/30 bg-slate-900/90 px-3 text-xs font-semibold text-amber-300 shadow-lg shadow-black/40 backdrop-blur-md transition-all duration-300 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 motion-reduce:transition-none"
    >
      <span className="text-sm" aria-hidden="true">🍪</span>
      <span
        aria-hidden={!expanded}
        className={`overflow-hidden whitespace-nowrap transition-all duration-300 motion-reduce:transition-none group-hover:ml-2 group-hover:max-w-32 group-hover:opacity-100 ${
          expanded ? "ml-2 max-w-32 opacity-100" : "ml-0 max-w-0 opacity-0"
        }`}
      >
        Cookie Settings
      </span>
    </button>
  );
}
