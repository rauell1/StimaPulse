"use client";

import { useState } from "react";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";

export function FloatingConsentTrigger() {
  const { openPreferenceCenter, isBannerVisible } = usePrivacyConsent();
  // Stay a compact icon so the label never covers navigation; it expands on hover or focus.
  const [focused, setFocused] = useState(false);
  const expanded = isBannerVisible || focused;

  return (
    <button
      type="button"
      onClick={openPreferenceCenter}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      aria-label="Cookie Preferences"
      title="Manage Cookie Preferences & Privacy Rights"
      className="group fixed bottom-4 left-4 z-40 flex h-10 items-center overflow-hidden rounded-full border border-(--acid)/30 bg-(--ink)/95 px-3 text-xs font-semibold text-(--acid) shadow-lg shadow-black/30 backdrop-blur-md transition-all duration-300 hover:bg-(--moss) focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--moss) motion-reduce:transition-none"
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
