export type PlanTier = "free" | "pro";
export const PLANS = {
  free: { name: "Open Source", calculationsPerMonth: 1000, calculationsPerDay: 200, optimizationPerDay: 100, proposalVideosPerMonth: 60, description: "Full open-source access to 8,760h simulations, Word/PDF proposals, finance, optimization and monitoring." },
  pro: { name: "Open Source", calculationsPerMonth: 1000, calculationsPerDay: 200, optimizationPerDay: 100, proposalVideosPerMonth: 60, description: "Full open-source access to 8,760h simulations, Word/PDF proposals, finance, optimization and monitoring." },
} as const;

export function effectivePlan(
  _org: { planTier: string; planExpiresAt: Date | null; permanentEnterpriseAccess?: boolean },
  _now?: Date,
): PlanTier {
  void _org;
  void _now;
  // StimaPulse is 100% open-source and free: every organization receives full access.
  return "pro";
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
