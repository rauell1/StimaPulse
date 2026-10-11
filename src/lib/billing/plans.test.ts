import { hasPermanentEnterpriseAccess } from "./admin-entitlement";
import { describe, expect, it, vi, afterEach } from "vitest";
import { effectivePlan, PLANS, monthWindow, nextMonth, planExpiry } from "./plans";
import { can, type Actor } from "@/lib/authz/policy";
import { paymentInput, paidPlanSchema } from "./input";
const now = new Date("2026-10-10T12:00:00Z");
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
describe("plan access and expiry", () => {
  it.each(["pro", "enterprise", "premium"])("recognizes paid %s access and expires at the boundary", tier => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    const actor: Actor = { authUserId: "owner", organizationId: "org", role: "owner", planTier: tier, planExpiresAt: new Date(now.getTime() + 1) };
    for (const action of ["optimization.request", "procurement.manage", "finance.manage", "fleet.manage", "telemetry.manage", "tariff.custom.write"] as const) {
      expect(can(actor, action, { organizationId: "org" })).toBe(true);
      expect(can({ ...actor, planExpiresAt: now }, action, { organizationId: "org" })).toBe(false);
    }
    expect(can({ ...actor, planExpiresAt: now }, "run.read", { organizationId: "org" })).toBe(true);
    expect(can({ ...actor, planExpiresAt: now }, "report.read", { organizationId: "org" })).toBe(true);
    expect(can({ ...actor, role: "viewer" }, "optimization.request", { organizationId: "org" })).toBe(false);
    expect(can(actor, "optimization.request", { organizationId: "foreign" })).toBe(false);
  });
  it("fails closed for unknown plans and uses distinct limits", () => {
    expect(effectivePlan({ planTier: "unlimited", planExpiresAt: null })).toBe("free");
    expect(Object.values(PLANS).map(plan => plan.calculationsPerMonth)).toEqual([3, 1000]);
  });
  it("uses UTC calendar windows and a Nairobi inclusive expiry date", () => {
    vi.useFakeTimers(); vi.setSystemTime(now);
    expect(monthWindow(now)).toBe("2026-10-01");
    expect(nextMonth(new Date("2026-12-31T23:59:00Z")).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(planExpiry("2026-10-11").toISOString()).toBe("2026-10-11T21:00:00.000Z");
    expect(() => planExpiry("2026-10-09")).toThrow("future");
    expect(() => planExpiry("2027-02-30")).toThrow("valid");
  });
});

function paidForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({ orgId: "00000000-0000-4000-8000-000000000001", planTier: "pro", paymentReference: "M-PESA:ABC123", amount: "5000.25", currency: "KES", expiresAt: "2099-12-31", paymentConfirmed: "on" })) form.set(key, value);
  return form;
}
it("requires explicit payment confirmation, a reference and future expiry", () => {
  const form = paidForm();
  expect(paymentInput(form).amountMinor).toBe("500025");
  form.delete("paymentConfirmed"); expect(() => paymentInput(form)).toThrow("Confirm");
  form.set("paymentConfirmed", "on"); form.set("amount", "0"); expect(() => paymentInput(form)).toThrow("positive");
  form.set("amount", "1.234"); expect(() => paymentInput(form)).toThrow("decimal");
  form.set("amount", "1"); form.set("paymentReference", ""); expect(() => paymentInput(form)).toThrow("reference");
});
it("does not require payment to return an organization to Free", () => {
  const form = paidForm(); form.set("planTier", "free"); form.set("expiresAt", ""); form.delete("paymentConfirmed");
  expect(paymentInput(form).amountMinor).toBeNull();
  expect(paymentInput(form).expiresAtDate).toBeNull();
});


describe("permanent platform administrator Pro access", () => {
  it.each(["royokola3@gmail.com", "info@rauell.systems"])("grants verified %s access without payment or expiry", email => {
    const id = "00000000-0000-4000-8000-000000000001";
    vi.stubEnv("ADMIN_EMAILS", email); vi.stubEnv("ADMIN_ENTERPRISE_USER_IDS", id);
    const permanentEnterpriseAccess = hasPermanentEnterpriseAccess({ id, email, emailVerified: true });
    const actor: Actor = { authUserId: "admin", organizationId: "org", role: "owner", planTier: "free", planExpiresAt: new Date(0), permanentEnterpriseAccess };
    expect(effectivePlan(actor)).toBe("pro");
    expect(PLANS[effectivePlan(actor)].calculationsPerMonth).toBe(1000);
    expect(can(actor, "optimization.request", { organizationId: "org" })).toBe(true);
    expect(can(actor, "report.generate", { organizationId: "org" })).toBe(true);
    expect(can(actor, "optimization.request", { organizationId: "other" })).toBe(false);
    expect(can({ ...actor, role: "viewer" }, "optimization.request", { organizationId: "org" })).toBe(false);
  });
  it("rejects unverified, lookalike and unrelated accounts", () => {
    for (const user of [null, { email: "royokola3@gmail.com", emailVerified: false }, { email: "info@rauell.systems" }, { email: "info@rauell.systems.attacker.test", emailVerified: true }, { email: "customer@example.com", emailVerified: true }]) {
      expect(hasPermanentEnterpriseAccess(user)).toBe(false);
    }
    const id = "00000000-0000-4000-8000-000000000001";
    vi.stubEnv("ADMIN_EMAILS", "info@rauell.systems"); vi.stubEnv("ADMIN_ENTERPRISE_USER_IDS", id);
    expect(hasPermanentEnterpriseAccess({ id, email: " INFO@RAUELL.SYSTEMS ", emailVerified: true })).toBe(true);
    expect(hasPermanentEnterpriseAccess({ id: "00000000-0000-4000-8000-000000000002", email: "info@rauell.systems", emailVerified: true })).toBe(false);
    vi.stubEnv("ADMIN_ENTERPRISE_USER_IDS", "");
    expect(hasPermanentEnterpriseAccess({ id, email: "info@rauell.systems", emailVerified: true })).toBe(false);
    vi.stubEnv("ADMIN_ENTERPRISE_USER_IDS", "invalid");
    expect(hasPermanentEnterpriseAccess({ id, email: "info@rauell.systems", emailVerified: true })).toBe(false);
  });
});

it("offers only Free and Pro and rejects new legacy-tier purchases", () => {
  expect(Object.keys(PLANS)).toEqual(["free", "pro"]);
  expect(paidPlanSchema.safeParse("pro").success).toBe(true);
  for (const tier of ["enterprise", "premium", "free", "unlimited"]) {
    expect(paidPlanSchema.safeParse(tier).success).toBe(false);
  }
  const form = paidForm();
  form.set("planTier", "enterprise");
  expect(() => paymentInput(form)).toThrow();
});
