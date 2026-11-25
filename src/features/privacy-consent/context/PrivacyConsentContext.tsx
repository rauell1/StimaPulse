"use client";

import { CONSENT_POLICY_VERSION,CONSENT_STORAGE_KEY,receiptSchema } from "../receipt";
import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import { BannerTheme, ConsentCategories, ConsentRegion, CookieItem, SupportedLanguage } from "../types/consent";
import { TRANSLATIONS, getTranslation } from "../config/i18n-translations";
import { detectUserRegion, setSimulatedRegion } from "../engine/geotargeting";
import { updateGoogleConsentModeV2, setDefaultGoogleConsentModeV2 } from "../engine/google-consent-v2";
import { initializeIABTCFStub } from "../engine/iab-tcf";
import { AutoBlockerEngine } from "../engine/auto-blocker";
import { CookieScannerEngine } from "../engine/cookie-scanner";
import { ConsentLoggerEngine } from "../engine/consent-logger";

const STORAGE_KEY = CONSENT_STORAGE_KEY;
const DEFAULTS_DISMISSED_KEY = "StimaPulse-cookie-defaults-dismissed";
const LANG_STORAGE_KEY = "StimaPulse-privacy-lang-v2";
const THEME_STORAGE_KEY = "StimaPulse-privacy-theme-v2";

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
  dismissBanner: () => void;
  rescanCookies: () => void;
}

const PrivacyConsentContext = createContext<PrivacyConsentContextType | undefined>(undefined);

export function PrivacyConsentProvider({ children }: { children: React.ReactNode }) {
  const pendingReceipt=useRef(false);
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
          const raw=JSON.parse(savedConsent) as { categories: ConsentCategories; ccpaOptOut?: boolean;policyVersion?:string;receiptPending?:boolean };
          const parsed={...raw,...receiptSchema.parse({policyVersion:raw.policyVersion,categories:raw.categories})};
          if(parsed.policyVersion!==CONSENT_POLICY_VERSION) throw new Error("Consent policy changed");
          pendingReceipt.current=!!parsed.receiptPending;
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
          const blocker = new AutoBlockerEngine(DEFAULT_CATEGORIES);
          blocker.init();
          setBlockerEngine(blocker);
          initializeIABTCFStub(DEFAULT_CATEGORIES, userRegion === "EU");
          setIsBannerVisible(localStorage.getItem(DEFAULTS_DISMISSED_KEY) !== CONSENT_POLICY_VERSION);
        }
      } else {
        setIsBannerVisible(localStorage.getItem(DEFAULTS_DISMISSED_KEY) !== CONSENT_POLICY_VERSION);
        initializeIABTCFStub(DEFAULT_CATEGORIES, userRegion === "EU");
        const blocker = new AutoBlockerEngine(DEFAULT_CATEGORIES);
        blocker.init();
        setBlockerEngine(blocker);
      }
    }, 0);

    return () => window.clearTimeout(initializationId);
  }, []);

  // Re-read authenticated receipts so withdrawal in another session takes effect.
  useEffect(()=>{
    let active=true;
    let unauthenticated=false;
    const isAuthenticatedArea=()=>/^\/(workspace|account)(\/|$)/.test(window.location.pathname);
    const sync=async()=>{
      if(!isAuthenticatedArea() || unauthenticated) return;
      try {
        if(pendingReceipt.current) {
          const raw=localStorage.getItem(STORAGE_KEY);
          if(!raw) return;
          const choice=JSON.parse(raw) as {policyVersion:string;categories:ConsentCategories;receiptPending?:boolean};
          const receipt=receiptSchema.parse({policyVersion:choice.policyVersion,categories:choice.categories});
          const written=await fetch('/api/privacy/consent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(receipt)});
          if(written.status===401) { unauthenticated=true; return; }
          if(active && written.ok && localStorage.getItem(STORAGE_KEY)===raw) {
            pendingReceipt.current=false;localStorage.setItem(STORAGE_KEY,JSON.stringify({...choice,receiptPending:false}));
          }
          return;
        }
        const response=await fetch('/api/privacy/consent',{cache:'no-store'});
        if(response.status===401) { unauthenticated=true; return; }
        if(!active || !response.ok || pendingReceipt.current) return;
        const {receipt}=await response.json() as {receipt?:{policyVersion:string;categories:ConsentCategories}|null};
        if(!active || pendingReceipt.current || !receipt) return;
        const parsed=receiptSchema.safeParse({policyVersion:receipt.policyVersion,categories:receipt.categories});
        const next=parsed.success?parsed.data.categories:DEFAULT_CATEGORIES;
        localStorage.setItem(STORAGE_KEY,JSON.stringify({policyVersion:parsed.success?CONSENT_POLICY_VERSION:receipt.policyVersion,categories:next,receiptPending:false}));
        setCategories(next);updateGoogleConsentModeV2(next);blockerEngine?.updateConsent(next);
        if(parsed.success) {setHasConsented(true);setIsBannerVisible(false);}
        if(!parsed.success) {setHasConsented(false);setIsBannerVisible(localStorage.getItem(DEFAULTS_DISMISSED_KEY)!==CONSENT_POLICY_VERSION);}
      } catch { /* Unavailable receipts never create new consent. */ }
    };
    // Only sync in authenticated areas; public pages store choices locally and flush after sign-in.
    // Sync on load, then on window focus at most every 10 minutes. A 30-second poll used to
    // run the session and database check about 660 times a day for a value that rarely changes;
    // choices made in this tab are written immediately by applyConsentChange below.
    const FOCUS_SYNC_INTERVAL_MS=10*60_000;
    let lastSync=0;
    const throttledSync=()=>{ if(Date.now()-lastSync<FOCUS_SYNC_INTERVAL_MS && !pendingReceipt.current) return; lastSync=Date.now(); void sync(); };
    if(isAuthenticatedArea()) { lastSync=Date.now(); void sync(); }
    const focus=()=>throttledSync();window.addEventListener('focus',focus);
    return ()=>{active=false;window.removeEventListener('focus',focus);};
  },[blockerEngine]);

  const t = getTranslation(language);

  const applyConsentChange = (newCats: ConsentCategories, optOutVal: boolean = ccpaOptOut) => {
    setCategories(newCats);
    setCcpaOptOut(optOutVal);
    setHasConsented(true);
    setIsBannerVisible(false);
    setIsPreferenceCenterOpen(false);

    pendingReceipt.current=true;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ categories: newCats, ccpaOptOut: optOutVal,policyVersion:CONSENT_POLICY_VERSION,receiptPending:true }));

    updateGoogleConsentModeV2(newCats);
    initializeIABTCFStub(newCats, region === "EU");

    if (blockerEngine) {
      blockerEngine.updateConsent(newCats);
    }

    // Audit Log recording
    ConsentLoggerEngine.logConsent(newCats, region, language, optOutVal);
    if(/^\/(workspace|account)(\/|$)/.test(window.location.pathname)) {
      void fetch("/api/privacy/consent",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({policyVersion:CONSENT_POLICY_VERSION,categories:newCats})}).then(response=>{if(response.ok) {
        const raw=localStorage.getItem(STORAGE_KEY);
        if(raw && JSON.stringify((JSON.parse(raw) as {categories:ConsentCategories}).categories)===JSON.stringify(newCats)) {pendingReceipt.current=false;localStorage.setItem(STORAGE_KEY,JSON.stringify({...JSON.parse(raw),receiptPending:false}));}
      }}).catch(()=>undefined);
    }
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
        dismissBanner: () => {
          // Dismissal is not consent: preserve denied optional categories and do
          // not create a consent receipt or enable tracking.
          try { localStorage.setItem(DEFAULTS_DISMISSED_KEY, CONSENT_POLICY_VERSION); } catch { /* Keep dismissal usable when storage is unavailable. */ }
          setIsBannerVisible(false);
        },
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
