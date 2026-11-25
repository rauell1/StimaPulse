export type PlanTier = "free";
export const PLANS = {
  free: { name: "Free", calculationsPerMonth: 1000, calculationsPerDay: 200, optimizationPerDay: 100, proposalVideosPerMonth: 60, description: "Full access to every StimaPulse workspace feature at no subscription cost." },
} as const;

export function effectivePlan(org: { planTier: string; planExpiresAt: Date | null }): PlanTier {
  void org;
  // Keep old plan records readable, but no longer use billing state to grant or
  // remove product access. All organizations use the free feature set and limits.
  return "free";
}

export function monthWindow(now = new Date()): string { return `${now.toISOString().slice(0, 7)}-01`; }
export function nextMonth(now = new Date()): Date { return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)); }

/** A date picked by the administrator stays valid through that day in Nairobi. */
export function planExpiry(date: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Choose a valid expiry date.");
  const value = new Date(`${date}T21:00:00.000Z`);
  if (!Number.isFinite(value.getTime()) || value.toISOString().slice(0, 10) !== date) throw new Error("Choose a valid expiry date.");
  if (value.getTime() <= Date.now()) throw new Error("Choose a future expiry date.");
  return value;
}
