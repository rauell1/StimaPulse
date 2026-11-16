"use client";

import { usePrivacyConsent } from "@/features/privacy-consent/context/PrivacyConsentContext";
import { GoogleAnalytics } from "@/features/privacy-consent/components/GoogleAnalytics";
import { MetaPixel } from "@/features/privacy-consent/components/MetaPixel";
import { META_PIXEL_ID } from "@/features/privacy-consent/engine/meta-pixel";

// Its own module so the root layout does not pull the account and recovery
// forms (and the auth client) into every page's JavaScript.
export function ConsentAnalytics() {
  const { categories, hasConsented } = usePrivacyConsent();
  if (!hasConsented) return null;
  return <>
    {categories.analytics && <GoogleAnalytics />}
    {categories.marketing && META_PIXEL_ID && <MetaPixel pixelId={META_PIXEL_ID} />}
  </>;
}
