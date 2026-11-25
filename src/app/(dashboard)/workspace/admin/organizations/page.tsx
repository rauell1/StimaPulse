import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, organizationMembers } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { effectivePlan } from "@/lib/billing/plans";
import { OrganizationPlanDialog } from "@/features/billing/organization-plan-dialog";
import { ConfirmSubmitButton } from "@/features/operations/confirm-submit-button";
import { suspendOrgAction, reinstateOrgAction } from "./actions";
import { AdminPill, AdminStats } from "../admin-ui";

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
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function PlanBadge({ tier }: { tier: string | null }) {
  const t = (tier ?? "free") as PlanTier;

  return <AdminPill tones={t === "free" ? ["plan"] : ["plan", "pro"]}>{t}</AdminPill>;
}

function StatusBadge({ deletedAt }: { deletedAt: Date | null }) {
  return deletedAt
    ? <AdminPill tones={["warn"]}>Suspended</AdminPill>
    : <AdminPill tones={["ok"]}>Workspace active</AdminPill>;
}

function formatDate(d: Date | null): string {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("en-KE", { year: "numeric", month: "short", day: "numeric" });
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
    const ownerContacts = db().select({
      organizationId: organizationMembers.organizationId,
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
        planTier: organizations.planTier,
        planExpiresAt: organizations.planExpiresAt,
        createdAt: organizations.createdAt,
        deletedAt: organizations.deletedAt,
        members: sql<number>`count(${organizationMembers.authUserId})`,
      })
      .from(organizations)
      .leftJoin(organizationMembers, eq(organizations.id, organizationMembers.organizationId))
      .leftJoin(ownerContacts, eq(ownerContacts.organizationId, organizations.id))
      .groupBy(organizations.id, ownerContacts.ownerEmails)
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
        <p className="admin-lede">Every active organization has free access to all workspace features. Billing records are retained for history only.</p>
      </div>

      <Link className="text-link" href="/workspace/admin/plan-requests">Review legacy billing history</Link>
      {/* Summary strip */}
      <AdminStats fill stats={[
          { label: "Organizations", value: orgs.length },
          { label: "Active", value: orgs.filter((o) => !o.deletedAt).length },
          { label: "Suspended", value: orgs.filter((o) => !!o.deletedAt).length },
          { label: "Free access", value: orgs.filter((o) => !o.deletedAt).length },
      ]} />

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
                  {["Workspace", "Owner emails", "Members", "Access", "Legacy expiry", "Status", "Actions"].map((h) => (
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
                      <PlanBadge tier={effectivePlan(org)} />
                      <div><small>Legacy stored tier: {org.planTier}</small></div>
                    </td>

                    {/* Expires */}
                    <td className="is-muted is-nowrap">
                      {org.planExpiresAt ? formatDate(new Date(org.planExpiresAt.getTime() - 1)) : "None"}
                    </td>

                    {/* Status */}
                    <td>
                      <StatusBadge deletedAt={org.deletedAt} />
                    </td>

                    {/* Actions */}
                    <td>
                      <OrganizationPlanDialog organizationName={org.name}>
                        <div className="admin-subpanel">
                          <p className="field-hint">Paid plan changes are retired. This workspace has full access at no cost.</p>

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
