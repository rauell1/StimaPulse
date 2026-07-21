export type SupportedLanguage =
  | "en" | "fr" | "de" | "es" | "it" | "pt" | "nl" | "sw"
  | "ar" | "zh" | "ja" | "ko" | "ru" | "hi" | "tr" | "pl"
  | "sv" | "da" | "no" | "fi" | "el" | "cs" | "hu" | "ro"
  | "th" | "vi" | "id" | "he" | "uk" | "ca" | "tl" | "ms"
  | "hr" | "sk" | "bn";

export type ConsentRegion = "EU" | "US-CA" | "GLOBAL";

export type BannerTheme = "dark" | "light" | "glassmorphism" | "brand";

export type BannerPosition = "bottom-bar" | "bottom-left" | "bottom-right" | "center-modal";

export interface ConsentCategories {
  necessary: boolean; // Always true
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  uncategorized: boolean;
}

export type CategoryKey = keyof ConsentCategories;

export interface CookieItem {
  id: string;
  name: string;
  domain: string;
  duration: string;
  category: CategoryKey;
  description: string;
  type: "cookie" | "localStorage" | "sessionStorage" | "script";
  provider: string;
  security?: {
    secure?: boolean;
    sameSite?: string;
    httpOnly?: boolean;
  };
}

export interface GCMv2State {
  ad_storage: "granted" | "denied";
  analytics_storage: "granted" | "denied";
  ad_user_data: "granted" | "denied";
  ad_personalization: "granted" | "denied";
  functionality_storage: "granted" | "denied";
  personalization_storage: "granted" | "denied";
  security_storage: "granted";
}

export interface TCF23State {
  tcString: string;
  cmpId: number;
  cmpVersion: number;
  gdprApplies: boolean;
  purposeConsents: Record<number, boolean>;
  vendorConsents: Record<number, boolean>;
}

export interface ConsentLogRecord {
  id: string;
  timestamp: string;
  anonymizedIp: string;
  region: ConsentRegion;
  categories: ConsentCategories;
  language: SupportedLanguage;
  gcmV2State: GCMv2State;
  tcf23TcString: string;
  ccpaOptOut: boolean;
  userAgent: string;
}

export interface PolicyConfig {
  companyName: string;
  websiteDomain: string;
  contactEmail: string;
  dpoEmail: string;
  address: string;
  effectiveDate: string;
  jurisdiction: string;
  analyticsProvider: string;
  databaseProvider: string;
  authProvider: string;
  hostingProvider: string;
  dataRetentionMonths: number;
}

export interface LanguageInfo {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  dir?: "ltr" | "rtl";
}
