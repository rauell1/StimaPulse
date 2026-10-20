import type { OrganizationRole } from "@/db/schema";
import { effectivePlan } from "@/lib/billing/plans";

/**
 * Central authorization policy.
 *
 * This is the ONLY place that decides what a role may do. Route handlers and
 * server components must resolve an Actor (see membership.ts) and call
 * `can()` before touching org-scoped data. UI hiding is presentation only -
 * enforcement happens here, server-side, on every read and write.
 *
 * The policy is a pure function so every role/action pair is unit-testable
 * without a database.
 */

export const ACTIONS = [
  // organizations
  "organization.read",
  "organization.update",
  "organization.delete",
  "organization.members.read",
  "organization.members.manage",
  "equipment.read",
  "equipment.manage",
  // customers
  "customer.create",
  "customer.read",
  "customer.update",
  "customer.delete",
  // sites
  "site.create",
  "site.read",
  "site.update",
  "site.delete",
  // scenarios and assumptions
  "scenario.create",
  "scenario.read",
  "scenario.update",
  "scenario.duplicate",
  "scenario.delete",
  "assumptions.write",
  // calculation runs
  "run.read",
  "run.request-preview",
  "run.request-authoritative",
  "run.cancel",
  "run.delete",
  // tariffs and reports
  "tariff.custom.write",
  "market-data.read",
  "market-data.manage",
  "optimization.request",
  "fleet.manage",
  "finance.manage",
  "procurement.manage",
  "telemetry.read",
  "telemetry.manage",
  "report.generate",
  "report.read",
  // exports and audit
  "export.data",
  "audit.read",
] as const;

export type Action = (typeof ACTIONS)[number];

/** An authenticated user resolved against one organization's membership. */
export interface Actor {
  authUserId: string;
  organizationId: string;
  role: OrganizationRole;
  planTier: string;
  planExpiresAt: Date | null;
  /** Server-resolved verified platform account entitlement, never client input. */
  permanentEnterpriseAccess?: boolean;
}

const VIEWER_ACTIONS: ReadonlySet<Action> = new Set<Action>([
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
]);

const MEMBER_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  ...VIEWER_ACTIONS,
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
]);

const ADMIN_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  "equipment.manage",
  ...MEMBER_ACTIONS,
  "organization.update",
  "organization.members.manage",
  "customer.delete",
  "site.delete",
  "scenario.delete",
  "export.data",
  "audit.read",
  "market-data.manage",
]);

const OWNER_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  ...ADMIN_ACTIONS,
  "organization.delete",
]);

const ROLE_ACTIONS: Record<OrganizationRole, ReadonlySet<Action>> = {
  viewer: VIEWER_ACTIONS,
  member: MEMBER_ACTIONS,
  admin: ADMIN_ACTIONS,
  owner: OWNER_ACTIONS,
};

/**
 * `resource.organizationId` must come from the database row being acted on
 * (or the org being addressed) - never from client input. The cross-org
 * check here is the last line of defense, not the only one.
 */
export function can(
  actor: Actor,
  action: Action,
  resource: { organizationId: string },
): boolean {
  if (actor.organizationId !== resource.organizationId) return false;
  if (!(ROLE_ACTIONS[actor.role]?.has(action) ?? false)) return false;

  const PREMIUM_ACTIONS = new Set<Action>([
    "optimization.request",
    "fleet.manage",
    "finance.manage",
    "procurement.manage",
    "telemetry.manage",
    "tariff.custom.write"
  ]);

  if (PREMIUM_ACTIONS.has(action)) {
    if (effectivePlan(actor) === "free") return false;
  }

  return true;
}

/** Actions that must write an audit event when performed. */
export const AUDITED_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  "equipment.manage",
  "organization.update",
  "organization.delete",
  "organization.members.manage",
  "customer.delete",
  "site.delete",
  "scenario.delete",
  "run.delete",
  "export.data",
  "report.generate",
  "market-data.manage",
  "procurement.manage",
  "telemetry.manage",
]);
