"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { BannerTheme, ConsentCategories, ConsentRegion, CookieItem, SupportedLanguage } from "../types/consent";
import { TRANSLATIONS, getTranslation } from "../config/i18n-translations";
import { detectUserRegion, setSimulatedRegion } from "../engine/geotargeting";
import { updateGoogleConsentModeV2, setDefaultGoogleConsentModeV2 } from "../engine/google-consent-v2";
import { initializeIABTCFStub } from "../engine/iab-tcf";
import { AutoBlockerEngine } from "../engine/auto-blocker";
import { CookieScannerEngine } from "../engine/cookie-scanner";
import { ConsentLoggerEngine } from "../engine/consent-logger";

const STORAGE_KEY = "safaricharge-privacy-consent-v2";
const LANG_STORAGE_KEY = "safaricharge-privacy-lang-v2";
const THEME_STORAGE_KEY = "safaricharge-privacy-theme-v2";

const DEFAULT_CATEGORIES: ConsentCategories = {
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
  uncategorized: false,
};

const ALL_ACCEPTED_CATEGORIES: ConsentCategories = {
  necessary: true,
  functional: true,
  analytics: true,
  marketing: true,
  uncategorized: true,
};

interface PrivacyConsentContextType {
  categories: ConsentCategories;
  language: SupportedLanguage;
  region: ConsentRegion;
  theme: BannerTheme;
  hasConsented: boolean;
  isBannerVisible: boolean;
  isPreferenceCenterOpen: boolean;
  ccpaOptOut: boolean;
  cookies: CookieItem[];
  t: ReturnType<typeof getTranslation>;
  acceptAll: () => void;
  rejectAll: () => void;
  saveCategories: (newCats: Partial<ConsentCategories>) => void;
  setLanguage: (lang: SupportedLanguage) => void;
  setRegion: (reg: ConsentRegion) => void;
  setTheme: (th: BannerTheme) => void;
  toggleCcpaOptOut: (optOut: boolean) => void;
  openPreferenceCenter: () => void;
  closePreferenceCenter: () => void;
  openBanner: () => void;
  rescanCookies: () => void;
}

const PrivacyConsentContext = createContext<PrivacyConsentContextType | undefined>(undefined);

export function PrivacyConsentProvider({ children }: { children: React.ReactNode }) {
  const [categories, setCategories] = useState<ConsentCategories>(DEFAULT_CATEGORIES);
  const [language, setLanguageState] = useState<SupportedLanguage>("en");
  const [region, setRegionState] = useState<ConsentRegion>("GLOBAL");
  const [theme, setThemeState] = useState<BannerTheme>("brand");
  const [hasConsented, setHasConsented] = useState<boolean>(false);
  const [isBannerVisible, setIsBannerVisible] = useState<boolean>(false);
  const [isPreferenceCenterOpen, setIsPreferenceCenterOpen] = useState<boolean>(false);
  const [ccpaOptOut, setCcpaOptOut] = useState<boolean>(false);
  const [cookies, setCookies] = useState<CookieItem[]>([]);
  const [blockerEngine, setBlockerEngine] = useState<AutoBlockerEngine | null>(null);

  // Hydration & initial load
  useEffect(() => {
    setDefaultGoogleConsentModeV2();

    // Defer browser-derived state until after hydration. This keeps the server
    // render deterministic and batches the initial client state update.
    const initializationId = window.setTimeout(() => {
      const userRegion = detectUserRegion();
      setRegionState(userRegion);

      // Language detection
      const savedLang = localStorage.getItem(LANG_STORAGE_KEY) as SupportedLanguage | null;
      if (savedLang && TRANSLATIONS[savedLang]) {
        setLanguageState(savedLang);
      } else {
        const browserLang = navigator.language.split("-")[0] as SupportedLanguage;
        if (TRANSLATIONS[browserLang]) {
          setLanguageState(browserLang);
        }
      }

      // Theme detection
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) as BannerTheme | null;
      if (savedTheme) setThemeState(savedTheme);

      // Initial Cookie & Tracker scan
      const scanner = new CookieScannerEngine();
      const discovered = scanner.scanInventory();
      setCookies(discovered);

      // Saved consent choices
      const savedConsent = localStorage.getItem(STORAGE_KEY);
      if (savedConsent) {
        try {
          const parsed = JSON.parse(savedConsent) as { categories: ConsentCategories; ccpaOptOut?: boolean };
          setCategories(parsed.categories);
          setCcpaOptOut(!!parsed.ccpaOptOut);
          setHasConsented(true);
          setIsBannerVisible(false);

          // Apply signals
          updateGoogleConsentModeV2(parsed.categories);
          initializeIABTCFStub(parsed.categories, userRegion === "EU");

          const blocker = new AutoBlockerEngine(parsed.categories);
          blocker.init();
          setBlockerEngine(blocker);
        } catch {
          setIsBannerVisible(true);
        }
      } else {
        setIsBannerVisible(true);
        const blocker = new AutoBlockerEngine(DEFAULT_CATEGORIES);
        blocker.init();
        setBlockerEngine(blocker);
      }
    }, 0);

    return () => window.clearTimeout(initializationId);
  }, []);

  const t = getTranslation(language);

  const applyConsentChange = (newCats: ConsentCategories, optOutVal: boolean = ccpaOptOut) => {
    setCategories(newCats);
    setCcpaOptOut(optOutVal);
    setHasConsented(true);
    setIsBannerVisible(false);
    setIsPreferenceCenterOpen(false);

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ categories: newCats, ccpaOptOut: optOutVal }));

    updateGoogleConsentModeV2(newCats);
    initializeIABTCFStub(newCats, region === "EU");

    if (blockerEngine) {
      blockerEngine.updateConsent(newCats);
    }

    // Audit Log recording
    ConsentLoggerEngine.logConsent(newCats, region, language, optOutVal);
  };

  const acceptAll = () => {
    applyConsentChange(ALL_ACCEPTED_CATEGORIES, false);
  };

  const rejectAll = () => {
    applyConsentChange(DEFAULT_CATEGORIES, true);
  };

  const saveCategories = (newCatsPartial: Partial<ConsentCategories>) => {
    const updated = { ...categories, ...newCatsPartial, necessary: true };
    applyConsentChange(updated);
  };

  const toggleCcpaOptOut = (optOut: boolean) => {
    const newCats = optOut ? DEFAULT_CATEGORIES : ALL_ACCEPTED_CATEGORIES;
    applyConsentChange(newCats, optOut);
  };

  const setLanguage = (lang: SupportedLanguage) => {
    setLanguageState(lang);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  };

  const setRegion = (reg: ConsentRegion) => {
    setRegionState(reg);
    setSimulatedRegion(reg);
    initializeIABTCFStub(categories, reg === "EU");
  };

  const setTheme = (th: BannerTheme) => {
    setThemeState(th);
    localStorage.setItem(THEME_STORAGE_KEY, th);
  };

  const rescanCookies = () => {
    const scanner = new CookieScannerEngine();
    const discovered = scanner.scanInventory();
    setCookies(discovered);
  };

  return (
    <PrivacyConsentContext.Provider
      value={{
        categories,
        language,
        region,
        theme,
        hasConsented,
        isBannerVisible,
        isPreferenceCenterOpen,
        ccpaOptOut,
        cookies,
        t,
        acceptAll,
        rejectAll,
        saveCategories,
        setLanguage,
        setRegion,
        setTheme,
        toggleCcpaOptOut,
        openPreferenceCenter: () => setIsPreferenceCenterOpen(true),
        closePreferenceCenter: () => setIsPreferenceCenterOpen(false),
        openBanner: () => setIsBannerVisible(true),
        rescanCookies,
      }}
    >
      {children}
    </PrivacyConsentContext.Provider>
  );
}

export function usePrivacyConsent() {
  const ctx = useContext(PrivacyConsentContext);
  if (!ctx) {
    throw new Error("usePrivacyConsent must be used within a PrivacyConsentProvider");
  }
  return ctx;
}
