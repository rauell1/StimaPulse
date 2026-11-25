import { describe, expect, it, vi, afterEach } from "vitest";
import { effectivePlan, PLANS, monthWindow, nextMonth, planExpiry } from "./plans";
import { can, type Actor } from "@/lib/authz/policy";
import { paymentInput } from "./input";
const now = new Date("2026-10-10T12:00:00Z");
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
describe("plan access and expiry", () => {
  it.each(["free", "pro", "enterprise", "premium", "unknown"])("keeps %s workspaces on the free feature set regardless of billing state", tier => {
    const actor: Actor = { authUserId: "owner", organizationId: "org", role: "owner", planTier: tier, planExpiresAt: new Date(0) };
    for (const action of ["optimization.request", "finance.manage", "fleet.manage", "telemetry.manage", "tariff.custom.write"] as const) {
      expect(can(actor, action, { organizationId: "org" })).toBe(true);
    }
    expect(effectivePlan(actor)).toBe("free");
    expect(can({ ...actor, role: "viewer" }, "optimization.request", { organizationId: "org" })).toBe(false);
    expect(can(actor, "optimization.request", { organizationId: "foreign" })).toBe(false);
  });
  it("uses the same free fair-use limits for every workspace", () => {
    expect(effectivePlan({ planTier: "unlimited", planExpiresAt: null })).toBe("free");
    expect(PLANS.free.calculationsPerMonth).toBe(1000);
    expect(PLANS.free.calculationsPerDay).toBe(200);
    expect(PLANS.free.optimizationPerDay).toBe(100);
    expect(PLANS.free.proposalVideosPerMonth).toBe(60);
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
