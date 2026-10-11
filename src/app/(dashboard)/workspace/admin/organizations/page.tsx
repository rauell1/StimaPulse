import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, organizationMembers } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { effectivePlan } from "@/lib/billing/plans";
import { hasPermanentEnterpriseAccess } from "@/lib/billing/admin-entitlement";
import { PlanForm } from "@/features/billing/plan-form";
import { PaymentFields } from "@/features/billing/payment-fields";
import { confirmPlanPaymentAction } from "@/features/billing/actions";
import { suspendOrgAction, reinstateOrgAction } from "./actions";

export const dynamic = "force-dynamic";

// ─── Types ───────────────────────────────────────────────────────────────────

type PlanTier = "free" | "pro" | "enterprise";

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
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function PlanBadge({ tier }: { tier: string | null }) {
  const t = (tier ?? "free") as PlanTier;

  const styles: Record<PlanTier | string, { background: string; color: string; border: string }> = {
    free: {
      background: "var(--surface-muted)",
      color: "var(--muted)",
      border: "1px solid var(--line)",
    },
    pro: {
      background: "color-mix(in srgb, var(--moss) 15%, transparent)",
      color: "var(--moss)",
      border: "1px solid color-mix(in srgb, var(--moss) 40%, transparent)",
    },
    enterprise: {
      background: "#ede9fe",
      color: "#7c3aed",
      border: "1px solid #c4b5fd",
    },
  };

  const s = styles[t] ?? styles.free;

  return (
    <span
      style={{
        display: "inline-block",
        padding: "0.2rem 0.65rem",
        borderRadius: 999,
        fontSize: "0.75rem",
        fontWeight: 600,
        textTransform: "capitalize",
        ...s,
      }}
    >
      {t}
    </span>
  );
}

function StatusBadge({ deletedAt }: { deletedAt: Date | null }) {
  const suspended = !!deletedAt;
  return (
    <span
      style={{
        display: "inline-block",
        padding: "0.2rem 0.65rem",
        borderRadius: 999,
        fontSize: "0.75rem",
        fontWeight: 600,
        background: suspended
          ? "color-mix(in srgb, var(--warning) 15%, transparent)"
          : "color-mix(in srgb, #22c55e 15%, transparent)",
        color: suspended ? "var(--warning)" : "#16a34a",
        border: suspended
          ? "1px solid color-mix(in srgb, var(--warning) 40%, transparent)"
          : "1px solid color-mix(in srgb, #22c55e 40%, transparent)",
      }}
    >
      {suspended ? "Suspended" : "Workspace active"}
    </span>
  );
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
        currentUserMember: sql<boolean>`coalesce(bool_or(${organizationMembers.authUserId}=${session.user.id}),false)`,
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
    <div style={{ padding: "2rem", maxWidth: 1100, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ marginBottom: "2rem" }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--fg)", marginBottom: "0.5rem" }}>
          Organization Management
        </h1>
        <p style={{ color: "var(--muted)", fontSize: "0.95rem" }}>
          Manage plans, confirmed external payments, expiry and workspace status for all organizations.
        </p>
      </div>

      {hasPermanentEnterpriseAccess(session.user) && <p>Your account has permanent Enterprise access with no payment or expiry. Organization subscriptions below apply to other workspace users.</p>}
      <Link href="/workspace/admin/plan-requests">Review plan requests and payment history</Link>
      {/* Summary strip */}
      <div
        style={{
          display: "flex",
          gap: "1rem",
          marginBottom: "1.75rem",
          flexWrap: "wrap",
        }}
      >
        {[
          { label: "Total Orgs", value: orgs.length },
          { label: "Active", value: orgs.filter((o) => !o.deletedAt).length },
          { label: "Suspended", value: orgs.filter((o) => !!o.deletedAt).length },
          { label: "Pro / Enterprise", value: orgs.filter((o) => effectivePlan(o) !== "free" && !o.deletedAt).length },
        ].map((stat) => (
          <div
            key={stat.label}
            style={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius-lg, 12px)",
              padding: "0.875rem 1.25rem",
              minWidth: 120,
              flex: "1 1 120px",
            }}
          >
            <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--fg)" }}>{stat.value}</div>
            <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: 2 }}>{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Error state */}
      {fetchError && (
        <div
          style={{
            background: "color-mix(in srgb, var(--warning) 12%, transparent)",
            border: "1px solid color-mix(in srgb, var(--warning) 40%, transparent)",
            borderRadius: "var(--radius-lg, 12px)",
            padding: "1rem 1.25rem",
            color: "var(--warning)",
            marginBottom: "1.5rem",
            fontSize: "0.875rem",
          }}
        >
          ⚠️ Failed to load organizations. Please refresh the page.
        </div>
      )}

      {/* Table */}
      {!fetchError && (
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-lg, 12px)",
            overflow: "hidden",
          }}
        >
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 780 }}>
              <thead>
                <tr style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--line)" }}>
                  {["Workspace", "Owner emails", "Members", "Plan", "Expires", "Status", "Actions"].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "0.75rem 1rem",
                        textAlign: "left",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        color: "var(--muted)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orgs.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        padding: "3rem 1rem",
                        textAlign: "center",
                        color: "var(--muted)",
                        fontSize: "0.9rem",
                      }}
                    >
                      No organizations found.
                    </td>
                  </tr>
                )}
                {orgs.map((org, i) => (
                  <tr
                    key={org.id}
                    style={{
                      borderBottom: i < orgs.length - 1 ? "1px solid var(--line)" : "none",
                      opacity: org.deletedAt ? 0.7 : 1,
                    }}
                  >
                    {/* Workspace */}
                    <td style={{ padding: "0.875rem 1rem" }}>
                      <div style={{ fontWeight: 600, fontSize: "0.9rem", color: "var(--fg)" }}>{org.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--muted)", marginTop: 2 }}>
                        {formatDate(org.createdAt)}
                      </div>
                    </td>

                    {/* Workspace owner contacts */}
                    <td style={{ padding: "0.875rem 1rem", fontSize: "0.85rem", color: "var(--muted)" }}>
                      {org.ownerEmails.length ? org.ownerEmails.map(email => <div key={email} style={{ overflowWrap: "anywhere" }}>{email}</div>) : "No owner email available"}
                    </td>

                    {/* Members */}
                    <td style={{ padding: "0.875rem 1rem", fontSize: "0.9rem", color: "var(--fg)", textAlign: "center" }}>
                      {Number(org.members)}
                    </td>

                    {/* Plan */}
                    <td style={{ padding: "0.875rem 1rem" }}>
                      <PlanBadge tier={effectivePlan(org)} />
                      {org.currentUserMember && hasPermanentEnterpriseAccess(session.user) && <p>Your access: <strong>Enterprise</strong><br /><small>Permanent administrator access</small></p>}
                      {org.planExpiresAt && org.planExpiresAt <= new Date() && <small>Paid access expired</small>}
                    </td>

                    {/* Expires */}
                    <td style={{ padding: "0.875rem 1rem", fontSize: "0.85rem", color: "var(--muted)", whiteSpace: "nowrap" }}>
                      {org.planExpiresAt ? formatDate(new Date(org.planExpiresAt.getTime() - 1)) : "-"}
                    </td>

                    {/* Status */}
                    <td style={{ padding: "0.875rem 1rem" }}>
                      <StatusBadge deletedAt={org.deletedAt} />
                    </td>

                    {/* Actions */}
                    <td style={{ padding: "0.875rem 1rem" }}>
                      <details style={{ position: "relative" }}>
                        <summary
                          style={{
                            cursor: "pointer",
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            color: "var(--moss)",
                            userSelect: "none",
                            listStyle: "none",
                            padding: "0.3rem 0.6rem",
                            border: "1px solid var(--line)",
                            borderRadius: 6,
                            display: "inline-block",
                          }}
                        >
                          Manage ▾
                        </summary>

                        <div
                          style={{
                            marginTop: "0.5rem",
                            padding: "1rem",
                            background: "var(--surface-muted)",
                            border: "1px solid var(--line)",
                            borderRadius: "var(--radius-lg, 12px)",
                            minWidth: 280,
                            display: "flex",
                            flexDirection: "column",
                            gap: "0.75rem",
                            zIndex: 10,
                          }}
                        >
                          <PlanForm action={confirmPlanPaymentAction} label="Save plan">
                            <input type="hidden" name="orgId" value={org.id} />
                            <label>Plan<select name="planTier" defaultValue={effectivePlan(org)}>
                              <option value="free">Free</option><option value="pro">Pro</option><option value="enterprise">Enterprise</option>
                            </select></label>
                            <PaymentFields expiry={toDateInputValue(org.planExpiresAt)} />
                          </PlanForm>

                          <hr style={{ border: "none", borderTop: "1px solid var(--line)", margin: "0.25rem 0" }} />

                          {/* Suspend / Reinstate */}
                          {org.deletedAt ? (
                            <form action={reinstateOrgAction}>
                              <input type="hidden" name="orgId" value={org.id} />
                              <button
                                type="submit"
                                style={{
                                  fontSize: "0.8rem",
                                  padding: "0.4rem 0.9rem",
                                  border: "1px solid color-mix(in srgb, #22c55e 40%, transparent)",
                                  borderRadius: 6,
                                  background: "color-mix(in srgb, #22c55e 12%, transparent)",
                                  color: "#16a34a",
                                  cursor: "pointer",
                                  fontWeight: 600,
                                }}
                              >
                                ✓ Reinstate Org
                              </button>
                            </form>
                          ) : (
                            <form action={suspendOrgAction}>
                              <input type="hidden" name="orgId" value={org.id} />
                              <button
                                type="submit"
                                style={{
                                  fontSize: "0.8rem",
                                  padding: "0.4rem 0.9rem",
                                  border: "1px solid color-mix(in srgb, var(--warning) 40%, transparent)",
                                  borderRadius: 6,
                                  background: "color-mix(in srgb, var(--warning) 12%, transparent)",
                                  color: "var(--warning)",
                                  cursor: "pointer",
                                  fontWeight: 600,
                                }}
                              >
                                ⊘ Suspend Org
                              </button>
                            </form>
                          )}
                        </div>
                      </details>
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
