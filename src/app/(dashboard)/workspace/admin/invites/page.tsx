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
          Public registration is open. You can also send selected users a private account invitation or a link to finish their organization setup.
        </p>
      </header>

      <section className="ws-card admin-featured-card">
        <div className="admin-featured-head">
          <h2>Invite someone directly</h2>
          <span className="admin-badge">Optional onboarding</span>
        </div>
        <p className="admin-featured-intro">
          Send a private invitation link to one email address. The recipient creates their account and organization; links remain active for 7 days.
        </p>
        <NotificationForm direct />
        <p className="admin-next-step">
          <strong>Next step after invite:</strong> The customer can start building as soon as their organization is created. No payment or plan activation is required.
        </p>
      </section>

      <section className="ws-card">
        <h2>Legacy waitlist follow-up</h2>
        <p>For people who joined before public registration opened: send a one-time setup note to confirmed waitlist entries without an organization. Previously notified users are skipped.</p>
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
