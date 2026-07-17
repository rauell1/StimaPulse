/** Shared email normalization for the V1 claim flow (matches import-side). */
export function normalizeEmailForClaim(email: string): string {
  return email.trim().toLowerCase();
}
