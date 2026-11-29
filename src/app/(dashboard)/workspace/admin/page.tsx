import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { privilegedDenial } from "@/lib/privileged-access";
import { db } from "@/db";
import { organizations, waitlistEntries, emailSubscribers, auditEvents, accessInvitations } from "@/db/schema";
import { count, eq } from "drizzle-orm";
import { ADMIN_GROUPS } from "./admin-groups";
import { AdminStats } from "./admin-ui";

export const dynamic = "force-dynamic";

export default async function AdminHubPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  const reauthRequired = privilegedDenial(session) === "reauthentication_required";
  const stats = { orgs: 0, waitlist: 0, invites: 0, subscribers: 0, recentEvents: 0 };
  try {
    const [orgsResult, waitlistResult, invitesResult, subscribersResult, eventsResult] = await Promise.allSettled([
      db().select({ n: count() }).from(organizations),
      db().select({ n: count() }).from(waitlistEntries),
      db().select({ n: count() }).from(accessInvitations),
      db().select({ n: count() }).from(emailSubscribers).where(eq(emailSubscribers.status, "subscribed")),
      db().select({ n: count() }).from(auditEvents),
    ]);
    if (orgsResult.status === "fulfilled") stats.orgs = orgsResult.value[0]?.n ?? 0;
    if (waitlistResult.status === "fulfilled") stats.waitlist = waitlistResult.value[0]?.n ?? 0;
    if (invitesResult.status === "fulfilled") stats.invites = invitesResult.value[0]?.n ?? 0;
    if (subscribersResult.status === "fulfilled") stats.subscribers = subscribersResult.value[0]?.n ?? 0;
    if (eventsResult.status === "fulfilled") stats.recentEvents = eventsResult.value[0]?.n ?? 0;
  } catch { /* ignore */ }

  return (
    <div className="admin-page admin-page-roomy admin-hub">
      <header className="admin-stack">
        <div>
          <h1>Admin <em>hub</em></h1>
          <p className="admin-lede">Run StimaPulse for every organization. Only platform administrators see this.</p>
          <p role={reauthRequired ? "alert" : undefined} className={reauthRequired ? "admin-note is-warning" : "admin-note"}>
            {reauthRequired
              ? "Your sign-in is older than 30 minutes. Sign out and sign in again before making administrative changes."
              : "Administrative changes require a sign-in within the last 30 minutes and are recorded in the audit log, including refused attempts. Multi-factor authentication is not available from the current auth provider."}
          </p>
        </div>

        <AdminStats stats={[
          { label: "Workspaces", value: stats.orgs },
          { label: "Invitations", value: stats.invites },
          { label: "Legacy waitlist", value: stats.waitlist },
          { label: "Subscribers", value: stats.subscribers },
          { label: "Audit events", value: stats.recentEvents },
        ]} />

        <div className="admin-hub-actions">
          <Link href="/workspace/admin/invites" className="primary-button">Send an invitation</Link>
          <Link href="/workspace/admin/plan-requests" className="text-link">Legacy billing history</Link>
          <span>Public registration is also open, so invitations are optional.</span>
        </div>
      </header>

      {/* Pages grouped by task; risky actions are labelled */}
      <div className="admin-hub-groups">
        {ADMIN_GROUPS.map(group => (
          <section key={group.id} className="admin-hub-group" aria-labelledby={`admin-group-${group.id}`}>
            <h2 id={`admin-group-${group.id}`}>{group.label}</h2>
            <ul>
              {group.links.map(card => (
                <li key={card.href}>
                  <Link href={card.href}>
                    <strong>{card.title}</strong>
                    <span>{card.description}</span>
                    {card.risky && <span className="admin-risk">Careful: {card.risky}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
