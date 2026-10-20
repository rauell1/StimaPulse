import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  AUDITED_ACTIONS,
  can,
  type Action,
  type Actor,
} from "./policy";
import { ORGANIZATION_ROLES, type OrganizationRole } from "@/db/schema";

const ORG = "11111111-1111-1111-1111-111111111111";
const OTHER_ORG = "22222222-2222-2222-2222-222222222222";

function actor(role: OrganizationRole): Actor {
  return { 
    authUserId: "user-1", 
    organizationId: ORG, 
    role,
    planTier: "premium",
    planExpiresAt: new Date(Date.now() + 86400000)
  };
}

// The full expected grant table. A policy change must be made twice - here
// and in policy.ts - so an accidental privilege change fails loudly.
const EXPECTED: Record<OrganizationRole, Action[]> = {
  viewer: [
    "equipment.read",
    "organization.read",
    "organization.members.read",
    "customer.read",
    "site.read",
    "scenario.read",
    "run.read",
    "report.read",
    "market-data.read",
    "telemetry.read",
  ],
  member: [
    "equipment.read",
    "organization.read",
    "organization.members.read",
    "customer.read",
    "site.read",
    "scenario.read",
    "run.read",
    "report.read",
    "market-data.read",
    "telemetry.read",
    "customer.create",
    "customer.update",
    "site.create",
    "site.update",
    "scenario.create",
    "scenario.update",
    "scenario.duplicate",
    "assumptions.write",
    "run.request-preview",
    "run.request-authoritative",
    "run.cancel",
    "run.delete",
    "tariff.custom.write",
    "report.generate",
    "optimization.request",
    "fleet.manage",
    "finance.manage",
    "procurement.manage",
    "telemetry.manage",
  ],
  admin: [
    "equipment.read", "equipment.manage",
    "organization.read",
    "organization.members.read",
    "customer.read",
    "site.read",
    "scenario.read",
    "run.read",
    "report.read",
    "market-data.read",
    "telemetry.read",
    "customer.create",
    "customer.update",
    "site.create",
    "site.update",
    "scenario.create",
    "scenario.update",
    "scenario.duplicate",
    "assumptions.write",
    "run.request-preview",
    "run.request-authoritative",
    "run.cancel",
    "run.delete",
    "tariff.custom.write",
    "report.generate",
    "optimization.request",
    "fleet.manage",
    "finance.manage",
    "procurement.manage",
    "telemetry.manage",
    "organization.update",
    "organization.members.manage",
    "customer.delete",
    "site.delete",
    "scenario.delete",
    "export.data",
    "audit.read",
    "market-data.manage",
  ],
  owner: [
    "equipment.read", "equipment.manage",
    "organization.read",
    "organization.members.read",
    "customer.read",
    "site.read",
    "scenario.read",
    "run.read",
    "report.read",
    "market-data.read",
    "telemetry.read",
    "customer.create",
    "customer.update",
    "site.create",
    "site.update",
    "scenario.create",
    "scenario.update",
    "scenario.duplicate",
    "assumptions.write",
    "run.request-preview",
    "run.request-authoritative",
    "run.cancel",
    "run.delete",
    "tariff.custom.write",
    "report.generate",
    "optimization.request",
    "fleet.manage",
    "finance.manage",
    "procurement.manage",
    "telemetry.manage",
    "organization.update",
    "organization.members.manage",
    "customer.delete",
    "site.delete",
    "scenario.delete",
    "export.data",
    "audit.read",
    "market-data.manage",
    "organization.delete",
  ],
};

describe("can() grant table", () => {
  for (const role of ORGANIZATION_ROLES) {
    const granted = new Set(EXPECTED[role]);
    for (const action of ACTIONS) {
      const expected = granted.has(action);
      it(`${role} ${expected ? "may" : "may NOT"} ${action}`, () => {
        expect(can(actor(role), action, { organizationId: ORG })).toBe(
          expected,
        );
      });
    }
  }
});

describe("can() tenant isolation", () => {
  it("denies every action against a different organization, even for owners", () => {
    for (const action of ACTIONS) {
      expect(
        can(actor("owner"), action, { organizationId: OTHER_ORG }),
      ).toBe(false);
    }
  });
});

describe("role escalation ordering", () => {
  it("each role's grants are a superset of the previous role's", () => {
    const order: OrganizationRole[] = ["viewer", "member", "admin", "owner"];
    for (let i = 1; i < order.length; i++) {
      for (const action of EXPECTED[order[i - 1]]) {
        expect(EXPECTED[order[i]]).toContain(action);
      }
    }
  });
});

describe("audited actions", () => {
  it("every audited action is a real action", () => {
    for (const action of AUDITED_ACTIONS) {
      expect(ACTIONS).toContain(action);
    }
  });

  it("destructive and privileged actions are audited", () => {
    for (const action of [
      "organization.delete",
      "organization.members.manage",
      "site.delete",
      "scenario.delete",
      "export.data",
    ] as const) {
      expect(AUDITED_ACTIONS.has(action)).toBe(true);
    }
  });
});
