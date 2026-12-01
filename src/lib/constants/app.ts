
export const APP = {
  NAME: process.env.NEXT_PUBLIC_APP_NAME || "StimaPulse",
  SHORT_NAME: process.env.NEXT_PUBLIC_APP_SHORT_NAME || "StimaPulse",
  MARKETING_URL: process.env.NEXT_PUBLIC_MARKETING_URL || "https://stimapulse.com",
  APP_URL: process.env.NEXT_PUBLIC_APP_URL || "https://stimapulse.com",
  API_BASE: process.env.NEXT_PUBLIC_API_BASE || "/api/v1/sp",
  WS_BASE: process.env.NEXT_PUBLIC_WS_BASE || "wss://stimapulse.com/api/v1/sp",
  ANALYTICS_PREFIX: process.env.NEXT_PUBLIC_ANALYTICS_PREFIX || "sp_",
} as const;

export const ROUTES = {
  // Marketing routes
  HOME: "/",
  FEATURES: "/features",
  PRICING: "/pricing",
  DOCS: "/docs",
  BLOG: "/blog",
  COMPANY: "/company",
  CONTACT: "/contact",
  // Dashboard routes
  DASHBOARD: "/dashboard",
  PROJECTS: "/projects",
  BATTERY_HEALTH: "/battery-health",
  WORKSPACE: "/workspace",
  ACCOUNT: "/account",
  DELIVERABLES: "/deliverables",
} as const;

/**
 * Monitored contact inbox. The former stimapulse.com addresses had no DNS/MX
 * records (checked 2026-09-29), so mail sent to them could never be delivered.
 */
export const PRIVACY_CONTACT_EMAIL = process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL || "privacy@stimapulse.com";
