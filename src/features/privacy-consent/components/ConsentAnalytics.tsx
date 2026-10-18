"use client";

import { Analytics } from "@vercel/analytics/next";
import { usePrivacyConsent } from "@/features/privacy-consent/context/PrivacyConsentContext";
import { analyticsAllowed, CONSENT_STORAGE_KEY } from "@/features/privacy-consent/receipt";
import { GoogleAnalytics } from "@/features/privacy-consent/components/GoogleAnalytics";

// Its own module so the root layout does not pull the account and recovery
// forms (and the auth client) into every page's JavaScript.
export function ConsentAnalytics() {
  const { categories, hasConsented } = usePrivacyConsent();
  if (!hasConsented || !categories.analytics) return null;
  return <><Analytics beforeSend={(event) => {
    try { return analyticsAllowed(localStorage.getItem(CONSENT_STORAGE_KEY)) ? event : null; }
    catch { return null; }
  }} /><GoogleAnalytics /></>;
}
