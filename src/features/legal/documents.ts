/** Published document versions, separate from optional cookie-purpose consent. */
export const LEGAL_DOCUMENTS = {
  terms: { title: "Terms of service", path: "/terms", version: "terms-2026-10-12-r2", updated: "2026-10-12" },
  privacy: { title: "Privacy notice", path: "/privacy", version: "privacy-2026-10-12-r2", updated: "2026-10-12" },
  cookies: { title: "Cookie policy", path: "/cookie-policy", version: "cookies-2026-10-12-r2", updated: "2026-10-12" },
} as const;
export type LegalDocumentId = keyof typeof LEGAL_DOCUMENTS;
