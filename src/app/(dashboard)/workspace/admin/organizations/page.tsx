import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, organizationMembers } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { effectivePlan } from "@/lib/billing/plans";
import { configuredAdminEmails, configuredEnterpriseUserIds } from "@/lib/config/runtime";
import { hasPermanentEnterpriseAccess } from "@/lib/billing/admin-entitlement";
import { PlanForm } from "@/features/billing/plan-form";
import { PlanPaymentEditor, OrganizationPlanDialog } from "@/features/billing/organization-plan-dialog";
import { confirmPlanPaymentAction } from "@/features/billing/actions";
import { ConfirmSubmitButton } from "@/features/operations/confirm-submit-button";
import { suspendOrgAction, reinstateOrgAction } from "./actions";

export const dynamic = "force-dynamic";

// ─── Types ───────────────────────────────────────────────────────────────────

type PlanTier = "free" | "pro";

interface OrgRow {
  id: string;
  name: string;
  ownerEmails: string[];
  planTier: string;
  planExpiresAt: Date | null;
  createdAt: Date | null;
  deletedAt: Date | null;
  members: number;
  currentUserMember: boolean;
  ownerHasPermanentProAccess: boolean;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function PlanBadge({ tier }: { tier: string | null }) {
  const t = (tier ?? "free") as PlanTier;

  return <span className={t === "free" ? "admin-pill is-plan" : "admin-pill is-plan is-pro"}>{t}</span>;
}

function StatusBadge({ deletedAt }: { deletedAt: Date | null }) {
  return deletedAt
    ? <span className="admin-pill is-warn">Suspended</span>
    : <span className="admin-pill is-ok">Workspace active</span>;
}

function formatDate(d: Date | null): string {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("en-KE", { year: "numeric", month: "short", day: "numeric" });
}

function toDateInputValue(d: Date | null): string {
  if (!d) return "";
  const date = new Date(d);
  return date.toISOString().split("T")[0];
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default async function OrganizationsAdminPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user || !session.user.emailVerified || !isSuperAdmin(session.user.email)) {
    redirect("/workspace");
  }

  let orgs: OrgRow[] = [];
  let fetchError = false;

  try {
    const entitledIds = configuredEnterpriseUserIds();
    const entitledEmails = configuredAdminEmails(process.env, "");
    const ownerContacts = db().select({
      organizationId: organizationMembers.organizationId,
      ownerHasPermanentProAccess: sql<boolean>`bool_or(u.id::text IN (${entitledIds.length ? sql.join(entitledIds.map(id => sql`${id}`), sql`,`) : sql`NULL`})
        AND lower(u.email) IN (${entitledEmails.length ? sql.join(entitledEmails.map(email => sql`${email}`), sql`,`) : sql`NULL`})
        AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true')`.as("owner_pro_access"),
      ownerEmails: sql<string[]>`array_agg(DISTINCT lower(u.email) ORDER BY lower(u.email))`.as("owner_emails"),
    }).from(organizationMembers)
      .innerJoin(sql`neon_auth."user" u`, sql`u.id::text=${organizationMembers.authUserId}`)
      .where(eq(organizationMembers.role, "owner"))
      .groupBy(organizationMembers.organizationId)
      .as("owner_contacts");
    const rows = await db()
      .select({
        id: organizations.id,
        name: organizations.name,
        ownerEmails: sql<string[]>`coalesce(${ownerContacts.ownerEmails}, ARRAY[]::text[])`,
        ownerHasPermanentProAccess: sql<boolean>`coalesce(${ownerContacts.ownerHasPermanentProAccess},false)`,
        planTier: organizations.planTier,
        planExpiresAt: organizations.planExpiresAt,
        createdAt: organizations.createdAt,
        deletedAt: organizations.deletedAt,
        members: sql<number>`count(${organizationMembers.authUserId})`,
        currentUserMember: sql<boolean>`coalesce(bool_or(${organizationMembers.authUserId}=${session.user.id}),false)`,
      })
      .from(organizations)
      .leftJoin(organizationMembers, eq(organizations.id, organizationMembers.organizationId))
      .leftJoin(ownerContacts, eq(ownerContacts.organizationId, organizations.id))
      .groupBy(organizations.id, ownerContacts.ownerEmails, ownerContacts.ownerHasPermanentProAccess)
      .orderBy(desc(organizations.createdAt));

    orgs = rows as OrgRow[];
  } catch (err) {
    console.error("[admin/organizations] fetch error:", err);
    fetchError = true;
  }

  return (
    <div className="admin-page">
      {/* Header */}
      <div className="admin-intro">
        <h1>
          Organizations
        </h1>
        <p className="admin-lede">
          Manage plans, confirmed external payments, expiry and workspace status for all organizations.
        </p>
      </div>

      {hasPermanentEnterpriseAccess(session.user) && <p className="field-hint">Your own account has permanent Pro access; plan badges show it for verified administrator owners.</p>}
      <Link className="text-link" href="/workspace/admin/plan-requests">Review plan requests and payment history</Link>
      {/* Summary strip */}
      <div className="admin-stats is-fill">
        {[
          { label: "Organizations", value: orgs.length },
          { label: "Active", value: orgs.filter((o) => !o.deletedAt).length },
          { label: "Suspended", value: orgs.filter((o) => !!o.deletedAt).length },
          { label: "Pro", value: orgs.filter((o) => effectivePlan({ ...o, permanentEnterpriseAccess: o.ownerHasPermanentProAccess || (o.currentUserMember && hasPermanentEnterpriseAccess(session.user)) }) !== "free" && !o.deletedAt).length },
        ].map((stat) => (
          <div key={stat.label} className="admin-stat">
            <div className="admin-stat-value">{stat.value}</div>
            <div className="admin-stat-label">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Error state */}
      {fetchError && (
        <div className="admin-alert">
          Failed to load organizations. Please refresh the page.
        </div>
      )}

      {/* Table */}
      {!fetchError && (
        <div className="admin-table-card">
          <div className="admin-table-scroll-x">
            <table className="admin-table is-wide">
              <thead>
                <tr>
                  {["Workspace", "Owner emails", "Members", "Plan", "Expires", "Status", "Actions"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orgs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="admin-table-empty">
                      No organizations found.
                    </td>
                  </tr>
                )}
                {orgs.map((org) => (
                  <tr key={org.id} className={org.deletedAt ? "is-dimmed" : undefined}>
                    {/* Workspace */}
                    <td>
                      <div className="is-strong">{org.name}</div>
                      <div className="admin-cell-sub">
                        {formatDate(org.createdAt)}
                      </div>
                    </td>

                    {/* Workspace owner contacts */}
                    <td className="is-muted">
                      {org.ownerEmails.length ? org.ownerEmails.map(email => <div key={email} className="is-nowrap">{email}</div>) : "No owner email available"}
                    </td>

                    {/* Members */}
                    <td className="is-center">
                      {Number(org.members)}
                    </td>

                    {/* Plan */}
                    <td>
                      <PlanBadge tier={effectivePlan({ ...org, permanentEnterpriseAccess: org.ownerHasPermanentProAccess || (org.currentUserMember && hasPermanentEnterpriseAccess(session.user)) })} />
                      {org.ownerHasPermanentProAccess ? <div><small>Permanent administrator access</small></div> : org.planExpiresAt && org.planExpiresAt <= new Date() && <div><small>Paid access expired</small></div>}
                    </td>

                    {/* Expires */}
                    <td className="is-muted is-nowrap">
                      {org.ownerHasPermanentProAccess ? "No expiry" : org.planExpiresAt ? formatDate(new Date(org.planExpiresAt.getTime() - 1)) : "None"}
                    </td>

                    {/* Status */}
                    <td>
                      <StatusBadge deletedAt={org.deletedAt} />
                    </td>

                    {/* Actions */}
                    <td>
                      <OrganizationPlanDialog organizationName={org.name}>
                        <div className="admin-subpanel">
                          <PlanForm action={confirmPlanPaymentAction} label="Save plan" confirmMessage={`Change the plan for ${org.name}? A paid plan records the payment details you entered.`}>
                            <input type="hidden" name="orgId" value={org.id} />
                            <PlanPaymentEditor defaultTier={effectivePlan(org)} expiry={toDateInputValue(org.planExpiresAt)} />
                          </PlanForm>

                          <hr className="admin-rule" />

                          {/* Suspend / Reinstate */}
                          {org.deletedAt ? (
                            <form action={reinstateOrgAction}>
                              <input type="hidden" name="orgId" value={org.id} />
                              <ConfirmSubmitButton
                                confirmMessage={`Reinstate ${org.name}? Its members can use the workspace again.`}
                                className="admin-action is-ok"
                              >
                                Reinstate workspace
                              </ConfirmSubmitButton>
                            </form>
                          ) : (
                            <form action={suspendOrgAction}>
                              <input type="hidden" name="orgId" value={org.id} />
                              <ConfirmSubmitButton
                                confirmMessage={`Suspend ${org.name}? Every member loses access to this workspace until you reinstate it. Their data is kept.`}
                                className="admin-action is-warn"
                              >
                                Suspend workspace
                              </ConfirmSubmitButton>
                            </form>
                          )}
                        </div>
                      </OrganizationPlanDialog>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
