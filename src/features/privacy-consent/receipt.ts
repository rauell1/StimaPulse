// zod/mini keeps the same rules with a much smaller browser bundle; this file loads on every page.
import * as z from "zod/mini";
// Bumped when Google Analytics was added, so earlier analytics consent is asked again.
export const CONSENT_POLICY_VERSION="2026-10-17";
export const receiptSchema=z.strictObject({policyVersion:z.literal(CONSENT_POLICY_VERSION),categories:z.strictObject({
  necessary:z.literal(true),functional:z.boolean(),analytics:z.boolean(),marketing:z.boolean(),uncategorized:z.boolean()
})});

export const CONSENT_STORAGE_KEY = "StimaPulse-privacy-consent-v2";

/** Check every event against the current choice, including after SDK unmount. */
export function analyticsAllowed(raw: string | null): boolean {
  if (!raw) return false;
  try {
    const choice = JSON.parse(raw);
    const parsed = receiptSchema.safeParse({policyVersion: choice.policyVersion, categories: choice.categories});
    return parsed.success && parsed.data.categories.analytics;
  } catch { return false; }
}
