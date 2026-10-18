import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { listAccessRecipients, type AccessOverview } from "@/features/access-invitations/service";
import { NotificationForm } from "./notification-form";
import { InvitesTable } from "./invites-table";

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

      <section className="ws-card admin-featured-card">
        <div className="admin-featured-head">
          <h2>⚡ Invite someone directly (VIP Onboarding)</h2>
          <span className="admin-badge">Tihada VIP / Early Access</span>
        </div>
        <p className="admin-featured-intro">
          Send a private invitation link to one email address. The recipient bypasses the public waitlist, creates their account, and names their organization. Links remain active for 7 days.
        </p>
        <NotificationForm direct />
        <p className="admin-next-step">
          <strong>Next step after invite:</strong> Once the customer creates their workspace, go to <a href="/workspace/admin/plan-requests">Plan requests and payments</a> to record their M-Pesa reference and activate their Pro plan.
        </p>
      </section>

      <section className="ws-card">
        <h2>Waitlist batch notifications</h2>
        <p>Send a one-time setup notification to all confirmed waitlist entries who do not have an organization yet. Previously notified users are skipped.</p>
        <NotificationForm />
      </section>

      {fetchError && (
        <div className="admin-status-box" role="alert">
          {fetchError}
        </div>
      )}

      <InvitesTable entries={entries} />
    </div>
  );
}
