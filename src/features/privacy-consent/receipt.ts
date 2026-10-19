// zod/mini keeps the same rules with a much smaller browser bundle; this file loads on every page.
import * as z from "zod/mini";
// Bumped when a provider is added, so earlier consent is asked again: Google Analytics
// on 2026-10-17, Meta Pixel advertising (marketing) on 2026-10-18.
export const CONSENT_POLICY_VERSION="2026-10-18";
export const receiptSchema=z.strictObject({policyVersion:z.literal(CONSENT_POLICY_VERSION),categories:z.strictObject({
  necessary:z.literal(true),functional:z.boolean(),analytics:z.boolean(),marketing:z.boolean(),uncategorized:z.boolean()
})});

export const CONSENT_STORAGE_KEY = "StimaPulse-privacy-consent-v2";

function categoryAllowed(raw: string | null, category: "analytics" | "marketing"): boolean {
  if (!raw) return false;
  try {
    const choice = JSON.parse(raw);
    const parsed = receiptSchema.safeParse({policyVersion: choice.policyVersion, categories: choice.categories});
    return parsed.success && parsed.data.categories[category];
  } catch { return false; }
}

/** Check every event against the current choice, including after SDK unmount. */
export function analyticsAllowed(raw: string | null): boolean {
  return categoryAllowed(raw, "analytics");
}

/** Advertising and retargeting (Meta Pixel) need the separate marketing choice. */
export function marketingAllowed(raw: string | null): boolean {
  return categoryAllowed(raw, "marketing");
}
