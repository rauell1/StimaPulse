export type PlanTier = "free" | "pro" | "enterprise";
export const PLANS = {
  free: { name: "Free", calculationsPerMonth: 3, calculationsPerDay: 3, optimizationPerDay: 0, description: "Try a complete assessment and view your saved results." },
  pro: { name: "Pro", calculationsPerMonth: 100, calculationsPerDay: 50, optimizationPerDay: 20, description: "Professional Word and PDF proposals, project tools and monitoring setup." },
  enterprise: { name: "Enterprise", calculationsPerMonth: 1000, calculationsPerDay: 200, optimizationPerDay: 100, description: "Everything in Pro with more capacity for a busy organization." },
} as const;

export function hasPermanentEnterpriseAccess(user: { email?: string | null; emailVerified?: boolean } | null | undefined): boolean {
  return user?.emailVerified === true && ["royokola3@gmail.com", "info@rauell.systems"].includes(user.email?.trim().toLowerCase() ?? "");
}

export function effectivePlan(org: { planTier: string; planExpiresAt: Date | null; permanentEnterpriseAccess?: boolean }, now = new Date()): PlanTier {
  if (org.permanentEnterpriseAccess === true) return "enterprise";
  if (org.planExpiresAt && org.planExpiresAt.getTime() <= now.getTime()) return "free";
  // Retain access for legacy paid rows until migration normalizes their name.
  if (org.planTier === "premium") return "pro";
  return org.planTier === "pro" || org.planTier === "enterprise" ? org.planTier : "free";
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
