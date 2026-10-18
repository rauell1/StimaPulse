import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { privilegedDenial } from "@/lib/privileged-access";
import { db } from "@/db";
import { organizations, waitlistEntries, emailSubscribers, auditEvents, accessInvitations } from "@/db/schema";
import { count, eq } from "drizzle-orm";
import { ADMIN_GROUPS } from "./admin-groups";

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
    <div className="admin-page admin-page-roomy">
      {/* Header */}
      <header className="admin-stack">
        <div>
          <h1>Admin Hub</h1>
          <p className="admin-lede">Run StimaPulse for every organization. Only platform administrators see this.</p>
          <p role={reauthRequired ? "alert" : undefined} className={reauthRequired ? "admin-note is-warning" : "admin-note"}>
            {reauthRequired
              ? "Your sign-in is older than 30 minutes. Sign out and sign in again before making administrative changes."
              : "Administrative changes require a sign-in within the last 30 minutes and are recorded in the audit log, including refused attempts. Multi-factor authentication is not available from the current auth provider."}
          </p>
        </div>

        {/* Quick stats strip */}
        <div className="admin-stats">
          {[
            { label: "Workspaces", value: stats.orgs },
            { label: "VIP & Invites", value: stats.invites },
            { label: "Waitlist", value: stats.waitlist },
            { label: "Subscribers", value: stats.subscribers },
            { label: "Audit events", value: stats.recentEvents },
          ].map(stat => (
            <div key={stat.label} className="admin-stat">
              <div className="admin-stat-value">{stat.value}</div>
              <div className="admin-stat-label">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Priority Quick Actions for Onboarding & Revenue */}
        <div className="admin-card-grid is-wide">
          <Link href="/workspace/admin/invites" className="admin-card-link">
            <div className="admin-card is-featured">
              <div className="admin-card-head">
                <span className="admin-card-title">⚡ Send VIP Invitation</span>
                <span className="admin-badge">Tihada / Early Access</span>
              </div>
              <p className="admin-card-text">
                Generate and email a private onboarding link so a customer skips the waitlist and sets up their organization immediately.
              </p>
            </div>
          </Link>

          <Link href="/workspace/admin/plan-requests" className="admin-card-link">
            <div className="admin-card">
              <div className="admin-card-head">
                <span className="admin-card-title">💳 Plan Requests & M-Pesa</span>
                <span className="admin-card-meta">Billing</span>
              </div>
              <p className="admin-card-text">
                Confirm external M-Pesa transaction reference codes and activate Pro subscriptions and calculation quotas.
              </p>
            </div>
          </Link>
        </div>
      </header>

      {/* Pages grouped by task; risky actions are labelled */}
      <div className="admin-stack-lg">
        {ADMIN_GROUPS.map(group => (
          <section key={group.id} aria-labelledby={`admin-group-${group.id}`}>
            <h2 id={`admin-group-${group.id}`} className="admin-group-title">
              {group.label}
            </h2>
            <div className="admin-card-grid">
              {group.links.map(card => (
                <Link key={card.href} href={card.href} className="admin-card-link">
                  <div className="admin-card">
                    <div className="admin-card-title">{card.title}</div>
                    <div className="admin-card-text">{card.description}</div>
                    {card.risky && <span className="admin-risk">Careful: {card.risky}</span>}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
