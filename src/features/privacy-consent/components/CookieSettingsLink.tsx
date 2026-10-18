"use client";

import { usePrivacyConsent } from "../context/PrivacyConsentContext";

/** Footer entry to the preference center; pages that render it hide the floating trigger. */
export function CookieSettingsLink() {
  const { openPreferenceCenter } = usePrivacyConsent();
  return <button type="button" className="footer-cookie-settings" onClick={openPreferenceCenter}>Cookie settings</button>;
}
