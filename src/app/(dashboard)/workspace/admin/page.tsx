import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { privilegedDenial } from "@/lib/privileged-access";
import { db } from "@/db";
import { organizations, waitlistEntries, emailSubscribers, auditEvents } from "@/db/schema";
import { count, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

interface AdminCard {
  href: string;
  title: string;
  description: string;
  badge?: string;
  category: "launch-critical" | "management" | "communication" | "monitoring";
}

const ADMIN_CARDS: AdminCard[] = [
  // Launch Critical
  { href: "/workspace/admin/invites", title: "Invite Controls", description: "Approve waitlist users and send signup links", category: "launch-critical", badge: "Critical" },
  { href: "/workspace/admin/health", title: "System Health", description: "Live status for DB, AI, email, and Redis", category: "launch-critical", badge: "Critical" },
  
  // Management

  { href: "/workspace/admin/support", title: "Customer Support", description: "Track customer requests and resolve issues", category: "management" },
  { href: "/workspace/admin/plan-requests", title: "Plan Requests & Payments", description: "Review upgrades, confirm external payments and check notification delivery", category: "management" },
  { href: "/workspace/admin/organizations", title: "Organization Management", description: "Manage plan tiers, trials, and suspend workspaces", category: "management" },
  { href: "/workspace/admin/directory", title: "Directory & Impersonation", description: "Browse any workspace as that tenant to debug", category: "management" },
  { href: "/workspace/admin/flags", title: "Feature Flags", description: "Control feature rollout per workspace", category: "management", badge: "Soon" },

  // Monitoring
  { href: "/workspace/electricity-prices", title: "Electricity Price Updates", description: "Check the last tariff scan and current StimaTracker prices", category: "monitoring" },
  { href: "/workspace/admin/analytics", title: "Platform Analytics", description: "Signups, active orgs, runs, and growth metrics", category: "monitoring" },
  { href: "/workspace/privacy-compliance", title: "Privacy Compliance", description: "Data requests, consent records and retention (privacy administrators only)", category: "monitoring" },
  { href: "/workspace/admin/audit", title: "Audit Log", description: "Track all platform actions for compliance", category: "monitoring" },
  { href: "/workspace/admin/usage", title: "AI & API Usage", description: "Monitor token consumption and costs", category: "monitoring" },
  
  // Communication
  { href: "/workspace/admin/audiences", title: "Audiences", description: "View waitlist entries and subscribers", category: "communication" },
  { href: "/workspace/admin/newsletters", title: "Newsletters", description: "Draft and broadcast messages", category: "communication" },
  { href: "/workspace/admin/alerts", title: "System Alerts", description: "Publish a global banner to all users", category: "communication" },
];

const CATEGORY_LABELS: Record<string, string> = {
  "launch-critical": "Launch Critical",
  "management": "Management",
  "monitoring": "Monitoring & Compliance",
  "communication": "Communication",
};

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

  const categories = ["launch-critical", "management", "monitoring", "communication"];

  return (
    <div className="shell" style={{ maxWidth: 1000, display: "flex", flexDirection: "column", gap: "3rem", padding: "2rem 0" }}>
      {/* Header */}
      <header style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
        <div>
          <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.75rem", fontWeight: 600, color: "var(--fg)", letterSpacing: "-0.02em" }}>Admin Hub</h1>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.95rem" }}>Platform management. Visible only to super administrators.</p>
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
            { label: "Audit Events", value: stats.recentEvents },
          ].map(stat => (
            <div key={stat.label} style={{ display: "flex", flexDirection: "column", gap: "0.25rem", padding: "1rem 1.5rem", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "8px", minWidth: 120 }}>
              <div style={{ fontSize: "1.5rem", fontWeight: 600, color: "var(--fg)" }}>{stat.value}</div>
              <div style={{ fontSize: "0.8rem", color: "var(--muted)", fontWeight: 500 }}>{stat.label}</div>
            </div>
          ))}
        </div>
      </header>

      {/* Grouped cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: "2.5rem" }}>
        {categories.map(cat => {
          const cards = ADMIN_CARDS.filter(c => c.category === cat);
          return (
            <section key={cat}>
              <h2 style={{ margin: "0 0 1rem", fontSize: "0.85rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)" }}>
                {CATEGORY_LABELS[cat]}
              </h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%,280px), 1fr))", gap: "1rem" }}>
                {cards.map(card => (
                  <Link
                    key={card.href}
                    href={card.href}
                    style={{ textDecoration: "none", display: "block", outline: "none" }}
                  >
                    <div style={{
                      background: "var(--surface)",
                      border: "1px solid var(--line)",
                      borderRadius: "8px",
                      padding: "1.25rem",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.75rem",
                      height: "100%",
                      transition: "border-color 0.15s, transform 0.15s",
                    }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
                        <div style={{ fontWeight: 600, color: "var(--fg)", fontSize: "0.95rem" }}>{card.title}</div>
                        {card.badge && (
                          <span style={{ 
                            fontSize: "0.7rem", 
                            fontWeight: 600, 
                            background: card.badge === "Critical" ? "var(--warning)" : "var(--surface-muted)", 
                            color: card.badge === "Critical" ? "var(--warning-surface)" : "var(--muted)", 
                            padding: "0.15rem 0.5rem", 
                            borderRadius: "999px",
                            whiteSpace: "nowrap"
                          }}>
                            {card.badge}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: "0.85rem", color: "var(--muted)", lineHeight: 1.4 }}>{card.description}</div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
