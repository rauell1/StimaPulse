"use client";

import Script from "next/script";
import { useEffect } from "react";
import { ensureGtag, setGoogleAnalyticsDisabled } from "../engine/google-consent-v2";

/** Public GA4 measurement ID for stimapulse.com. */
export const GA_MEASUREMENT_ID = "G-ERCQVPV5PB";

/**
 * Loads Google Analytics 4. Render only after the visitor accepts analytics:
 * the consent defaults and updates are already queued on `dataLayer`.
 * Configuration runs from this module rather than an inline script so the
 * nonce-based CSP needs no `unsafe-inline`.
 */
export function GoogleAnalytics() {
  useEffect(() => {
    setGoogleAnalyticsDisabled(GA_MEASUREMENT_ID, false);
    const gtag = ensureGtag();
    gtag("js", new Date());
    gtag("config", GA_MEASUREMENT_ID);
    // Unmounts when analytics consent is withdrawn; the loaded tag stays in the page, so silence it.
    return () => setGoogleAnalyticsDisabled(GA_MEASUREMENT_ID, true);
  }, []);
  return <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`} strategy="afterInteractive" />;
}
