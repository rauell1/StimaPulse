import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { privilegedDenial } from "@/lib/privileged-access";
import { db } from "@/db";
import { organizations, waitlistEntries, emailSubscribers, auditEvents } from "@/db/schema";
import { count, eq } from "drizzle-orm";
import { ADMIN_GROUPS } from "./admin-groups";

export const dynamic = "force-dynamic";

export default async function AdminHubPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  const reauthRequired = privilegedDenial(session) === "reauthentication_required";
  const stats = { orgs: 0, waitlist: 0, subscribers: 0, recentEvents: 0 };
  try {
    const [orgsResult, waitlistResult, subscribersResult, eventsResult] = await Promise.allSettled([
      db().select({ n: count() }).from(organizations),
      db().select({ n: count() }).from(waitlistEntries),
      db().select({ n: count() }).from(emailSubscribers).where(eq(emailSubscribers.status, "subscribed")),
      db().select({ n: count() }).from(auditEvents),
    ]);
    if (orgsResult.status === "fulfilled") stats.orgs = orgsResult.value[0]?.n ?? 0;
    if (waitlistResult.status === "fulfilled") stats.waitlist = waitlistResult.value[0]?.n ?? 0;
    if (subscribersResult.status === "fulfilled") stats.subscribers = subscribersResult.value[0]?.n ?? 0;
    if (eventsResult.status === "fulfilled") stats.recentEvents = eventsResult.value[0]?.n ?? 0;
  } catch { /* ignore */ }

  return (
    <div className="shell" style={{ maxWidth: 1000, display: "flex", flexDirection: "column", gap: "3rem", padding: "2rem 0" }}>
      {/* Header */}
      <header style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
        <div>
          <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.75rem", fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.02em" }}>Admin Hub</h1>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.95rem" }}>Run StimaPulse for every organization. Only platform administrators see this.</p>
          <p role={reauthRequired ? "alert" : undefined} style={{ margin: "0.75rem 0 0", color: reauthRequired ? "var(--warning)" : "var(--muted)", fontSize: "0.85rem" }}>
            {reauthRequired
              ? "Your sign-in is older than 30 minutes. Sign out and sign in again before making administrative changes."
              : "Administrative changes require a sign-in within the last 30 minutes and are recorded in the audit log, including refused attempts. Multi-factor authentication is not available from the current auth provider."}
          </p>
        </div>

        {/* Quick stats strip */}
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {[
            { label: "Workspaces", value: stats.orgs },
            { label: "Waitlist", value: stats.waitlist },
            { label: "Subscribers", value: stats.subscribers },
            { label: "Audit events", value: stats.recentEvents },
          ].map(stat => (
            <div key={stat.label} style={{ display: "flex", flexDirection: "column", gap: "0.25rem", padding: "1rem 1.5rem", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "8px", minWidth: 120 }}>
              <div style={{ fontSize: "1.5rem", fontWeight: 600, color: "var(--fg)" }}>{stat.value}</div>
              <div style={{ fontSize: "0.8rem", color: "var(--muted)", fontWeight: 500 }}>{stat.label}</div>
            </div>
          ))}
        </div>
      </header>

      {/* Pages grouped by task; risky actions are labelled */}
      <div style={{ display: "flex", flexDirection: "column", gap: "2.5rem" }}>
        {ADMIN_GROUPS.map(group => (
          <section key={group.id} aria-labelledby={`admin-group-${group.id}`}>
            <h2 id={`admin-group-${group.id}`} style={{ margin: "0 0 1rem", fontSize: "0.85rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)" }}>
              {group.label}
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%,280px), 1fr))", gap: "1rem" }}>
              {group.links.map(card => (
                <Link key={card.href} href={card.href} style={{ textDecoration: "none", display: "block" }}>
                  <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "8px", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.5rem", height: "100%" }}>
                    <div style={{ fontWeight: 600, color: "var(--fg)", fontSize: "0.95rem" }}>{card.title}</div>
                    <div style={{ fontSize: "0.85rem", color: "var(--muted)", lineHeight: 1.4 }}>{card.description}</div>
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
