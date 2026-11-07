"use client";

import { useState, useSyncExternalStore } from "react";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";

const subscribeToNothing = () => () => {};

export function FloatingConsentTrigger() {
  const { openPreferenceCenter, isBannerVisible, hasConsented } = usePrivacyConsent();
  // False during server rendering and hydration, true once running in the browser.
  const mounted = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  const [focused, setFocused] = useState(false);

  // Autohide: do not show before hydration, when the banner is visible, or once the user
  // has already set or displayed what cookies they want.
  if (!mounted || isBannerVisible || hasConsented) return null;

  return (
    <button
      type="button"
      onClick={openPreferenceCenter}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      aria-label="Cookie Preferences"
      title="Manage Cookie Preferences & Privacy Rights"
      className="consent-trigger group fixed bottom-4 left-4 z-40 flex h-10 items-center overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-xs! font-bold! text-[var(--moss)] shadow-[var(--shadow-card)] transition-all duration-300 hover:border-[var(--moss)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--moss)] motion-reduce:transition-none"
    >
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3a9 9 0 1 0 9 9 4 4 0 0 1-5-5 4 4 0 0 1-4-4Z" />
        <path d="M8.5 12.5h.01M12 16h.01M15.5 13.5h.01" />
      </svg>
      <span
        aria-hidden={!focused}
        className={`overflow-hidden whitespace-nowrap transition-all duration-300 motion-reduce:transition-none group-hover:ml-2 group-hover:max-w-32 group-hover:opacity-100 ${
          focused ? "ml-2 max-w-32 opacity-100" : "ml-0 max-w-0 opacity-0"
        }`}
      >
        Cookie Settings
      </span>
    </button>
  );
}
