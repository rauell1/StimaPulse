import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { listAccessRecipients, type AccessOverview } from "@/features/access-invitations/service";
import { NotificationForm, RevokeForm } from "./notification-form";
import { LocalTime } from "@/components/local-time";


export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function InvitesPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user?.emailVerified || !isSuperAdmin(session?.user?.email)) {
    redirect("/workspace");
  }

  let entries: AccessOverview[] = [];
  let fetchError: string | null = null;

  try {
    entries = await listAccessRecipients();
  } catch (err) {
    console.error("[admin/invites] Failed to fetch waitlist entries:", err);
    fetchError = "Could not load waitlist entries. Please try again.";
  }

  return (
    <div className="admin-page">
      <header>
        <h1>Invitations and setup</h1>
        <p className="ws-muted">
          Send confirmed users a private account invitation or a link to finish their organization and first system. Users with an organization are skipped. Public registration can stay closed.
        </p>
      </header>

      <section className="ws-card" style={{ border: "1.5px solid var(--moss, #275D4A)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
          <h2 style={{ color: "var(--moss, #275D4A)", margin: 0 }}>⚡ Invite someone directly (VIP Onboarding)</h2>
          <span style={{ fontSize: "0.78rem", background: "rgba(39,93,74,0.12)", color: "var(--moss)", padding: "2px 8px", borderRadius: "999px", fontWeight: 600 }}>Tihada VIP / Early Access</span>
        </div>
        <p style={{ marginTop: "0.5rem" }}>
          Send a private invitation link to one email address. The recipient bypasses the public waitlist, creates their account, and names their organization. Links remain active for 7 days.
        </p>
        <NotificationForm direct />
        <p style={{ fontSize: "0.85rem", color: "var(--muted)", marginTop: "1rem", borderTop: "1px solid var(--line)", paddingTop: "0.75rem" }}>
          <strong>Next step after invite:</strong> Once the customer creates their workspace, go to <a href="/workspace/admin/plan-requests" style={{ color: "var(--moss)", fontWeight: 600, textDecoration: "underline" }}>Plan requests and payments</a> to record their M-Pesa reference and activate their Pro plan.
        </p>
      </section>

      <section className="ws-card">
        <h2>Waitlist batch notifications</h2>
        <p>Send a one-time setup notification to all confirmed waitlist entries who do not have an organization yet. Previously notified users are skipped.</p>
        <NotificationForm />
      </section>

      {fetchError && (
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--warning)",
            borderRadius: "var(--radius-lg, 12px)",
            padding: "1rem",
            marginBottom: "1.5rem",
            color: "var(--warning)",
          }}
        >
          {fetchError}
        </div>
      )}

      {!fetchError && entries.length === 0 && (
        <p style={{ color: "var(--muted)" }}>No invitations or waitlist entries yet.</p>
      )}

      {entries.length > 0 && (
        <div
          style={{
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-lg, 12px)",
            overflowX: "auto",
            background: "var(--surface)",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)", background: "var(--surface-muted)" }}>
                {["Email", "Access", "Last notification", "Actions"].map((col) => (
                  <th
                    key={col}
                    style={{
                      padding: "0.75rem 1rem",
                      textAlign: "left",
                      fontWeight: 600,
                      color: "var(--muted)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, idx) => {
                const isConfirmed = entry.status === "confirmed" || entry.status === "direct";
                const accessStatus = entry.hasOrganization ? "Ready" : entry.hasAccount ? "Account created" : entry.revokedAt ? "Revoked" : entry.usedAt ? "Link used - resend" : entry.notifiedAt && entry.expired ? "Expired" : entry.notifiedAt ? "Invited" : entry.deliveryPending ? "Pending delivery" : entry.status === "pending" ? "Awaiting confirmation" : "Not invited";
                return (
                  <tr
                    key={entry.email}
                    style={{
                      borderBottom: idx < entries.length - 1 ? "1px solid var(--line)" : "none",
                    }}
                  >
                    <td style={{ padding: "0.75rem 1rem", color: "var(--fg)" }}>
                      {entry.email}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 10px",
                          borderRadius: 999,
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          background: isConfirmed ? "rgba(45,106,79,0.12)" : "var(--surface-muted)",
                          color: isConfirmed ? "var(--moss)" : "var(--muted)",
                          border: `1px solid ${isConfirmed ? "var(--moss)" : "var(--line)"}`,
                        }}
                      >
                        {accessStatus}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      {entry.notifiedAt ? <span className="admin-nowrap"><LocalTime date={entry.notifiedAt} /></span> : "Not sent"}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      {entry.hasOrganization ? <span>Already set up</span> : isConfirmed ? <NotificationForm email={entry.email} sent={Boolean(entry.notifiedAt) || entry.deliveryPending} /> : <span className="field-hint">Awaiting email confirmation</span>}
                      {!entry.hasAccount && !entry.usedAt && !entry.revokedAt && entry.notifiedAt && <RevokeForm email={entry.email} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ marginTop: "1rem", color: "var(--muted)", fontSize: "0.8rem" }}>
        {entries.length} entr{entries.length === 1 ? "y" : "ies"} total ·{" "}
        {entries.filter((e) => e.status === "confirmed").length} confirmed
      </p>
    </div>
  );
}
