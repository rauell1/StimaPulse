import { ConsentCategories, GCMv2State } from "../types/consent";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** gtag.js only reads commands pushed as the `arguments` object, not as arrays. */
export function ensureGtag(): (...args: unknown[]) => void {
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer.push(arguments);
    };
  }
  return window.gtag;
}

/**
 * Google's documented opt-out: while set, an already loaded gtag.js sends nothing
 * for this measurement ID, including cookieless pings after consent is withdrawn.
 */
export function setGoogleAnalyticsDisabled(measurementId: string, disabled: boolean): void {
  (window as unknown as Record<string, boolean>)[`ga-disable-${measurementId}`] = disabled;
}

export function categoriesToGCMv2(categories: ConsentCategories): GCMv2State {
  return {
    ad_storage: categories.marketing ? "granted" : "denied",
    analytics_storage: categories.analytics ? "granted" : "denied",
    ad_user_data: categories.marketing ? "granted" : "denied",
    ad_personalization: categories.marketing ? "granted" : "denied",
    functionality_storage: categories.functional ? "granted" : "denied",
    personalization_storage: categories.functional ? "granted" : "denied",
    security_storage: "granted",
  };
}

export function updateGoogleConsentModeV2(categories: ConsentCategories): void {
  if (typeof window === "undefined") return;

  const gtag = ensureGtag();

  const gcmState = categoriesToGCMv2(categories);

  // Dispatch consent update signal
  gtag("consent", "update", gcmState);
}

export function setDefaultGoogleConsentModeV2(): void {
  if (typeof window === "undefined") return;

  const gtag = ensureGtag();

  // Set initial default consent signal as denied until user makes choice
  gtag("consent", "default", {
    ad_storage: "denied",
    analytics_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    functionality_storage: "denied",
    personalization_storage: "denied",
    security_storage: "granted",
    wait_for_update: 500,
  });
}
