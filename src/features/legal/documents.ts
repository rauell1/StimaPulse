/** Published document versions, separate from optional cookie-purpose consent. */
export const LEGAL_DOCUMENTS = {
  terms: { title: "Terms of service", path: "/terms", version: "terms-2026-11-19", updated: "2026-11-19" },
  privacy: { title: "Privacy notice", path: "/privacy", version: "privacy-2026-11-29", updated: "2026-11-29" },
  cookies: { title: "Cookie policy", path: "/cookie-policy", version: "cookies-2026-11-29", updated: "2026-11-29" },
} as const;
export type LegalDocumentId = keyof typeof LEGAL_DOCUMENTS;
