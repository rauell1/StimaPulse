"use client";

import { CookieBanner } from "./CookieBanner";
import { FloatingConsentTrigger } from "./FloatingConsentTrigger";
import { PreferenceCenterModal } from "./PreferenceCenterModal";
import { PrivacyConsentProvider } from "../context/PrivacyConsentContext";

export function AdvancedPrivacyConsent({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <PrivacyConsentProvider>
      {children}
      <CookieBanner />
      <PreferenceCenterModal />
      <FloatingConsentTrigger />
    </PrivacyConsentProvider>
  );
}
