/**
 * Newsletter content categories a subscriber can opt into. Kept in a leaf
 * module (no imports) so the DB schema, email templates, and UI can all share
 * one source of truth without layering cycles.
 *
 * Adding or renaming a category is a brand-content change: update the
 * keep-up-to-date checklist in docs/EMAIL_BRANDING.md at the same time.
 */

export const EMAIL_CATEGORIES = [
  "product_updates",
  "energy_insights",
  "newsletter",
  "announcements",
] as const;

export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

export const EMAIL_CATEGORY_LABELS: Record<EmailCategory, string> = {
  product_updates: "Product updates",
  energy_insights: "Energy insights & tips",
  newsletter: "Newsletter roundup",
  announcements: "Product announcements",
};

export const EMAIL_CATEGORY_DESCRIPTIONS: Record<EmailCategory, string> = {
  product_updates: "New features and improvements to the planning workspace.",
  energy_insights:
    "Practical solar, storage, and EV-charging guidance for African markets.",
  newsletter: "A periodic digest of updates, insights, and highlights.",
  announcements: "Occasional major announcements only.",
};

export function isEmailCategory(value: string): value is EmailCategory {
  return (EMAIL_CATEGORIES as readonly string[]).includes(value);
}

/** Normalizes an arbitrary list to known categories, de-duplicated in order. */
export function normalizeCategories(values: readonly string[]): EmailCategory[] {
  const seen = new Set<EmailCategory>();
  for (const value of values) {
    if (isEmailCategory(value)) seen.add(value);
  }
  return EMAIL_CATEGORIES.filter((category) => seen.has(category));
}
