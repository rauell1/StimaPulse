import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, waitlistEntries, emailSubscribers, auditEvents } from "@/db/schema";
import { count, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

interface AdminCard {
  href: string;
  icon: string;
  title: string;
  description: string;
  badge?: string;
  badgeColor?: string;
  category: "launch-critical" | "management" | "communication" | "monitoring";
}

const ADMIN_CARDS: AdminCard[] = [
  // Launch Critical
  { href: "/workspace/admin/invites", icon: "✉️", title: "Invite Controls", description: "Approve waitlist users and send them signup invites", category: "launch-critical", badge: "Launch critical", badgeColor: "#dc2626" },
  { href: "/workspace/admin/health", icon: "💚", title: "System Health", description: "Live green/red status for DB, AI, email, and Redis", category: "launch-critical", badge: "Launch critical", badgeColor: "#dc2626" },
  { href: "/workspace/admin/organizations", icon: "🏢", title: "Organization Management", description: "Manage plan tiers, trial periods, and suspend workspaces", category: "management" },
  { href: "/workspace/admin/analytics", icon: "📊", title: "Platform Analytics", description: "Signups, active orgs, runs, and growth metrics", category: "monitoring" },
  // Communication
  { href: "/workspace/admin/audiences", icon: "👥", title: "Audiences", description: "View waitlist entries and newsletter subscribers", category: "communication" },
  { href: "/workspace/admin/newsletters", icon: "📬", title: "Newsletters", description: "Draft and broadcast messages to subscribers", category: "communication" },
  { href: "/workspace/admin/alerts", icon: "📢", title: "System Alerts", description: "Publish a global banner visible to all users", category: "communication" },
  // Monitoring & Compliance
  { href: "/workspace/admin/audit", icon: "🔍", title: "Audit Log", description: "Track all platform actions for compliance and debugging", category: "monitoring" },
  { href: "/workspace/admin/usage", icon: "🤖", title: "AI & API Usage", description: "Monitor token consumption and infrastructure costs", category: "monitoring" },
  { href: "/workspace/admin/directory", icon: "🗂️", title: "Directory & Impersonation", description: "Browse any workspace as that tenant to debug issues", category: "management" },
  // Future
  { href: "/workspace/admin/flags", icon: "🚩", title: "Feature Flags", description: "Control feature rollout per workspace (coming soon)", category: "management", badge: "Coming soon", badgeColor: "#6b7280" },
];

const CATEGORY_LABELS: Record<string, string> = {
  "launch-critical": "🔴 Launch Critical",
  "management": "🏢 Management",
  "communication": "📬 Communication",
  "monitoring": "📊 Monitoring & Compliance",
};

export default async function AdminHubPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!isSuperAdmin(session.user.email)) redirect("/workspace");

  // Quick stats for the hub header
  let stats = { orgs: 0, waitlist: 0, subscribers: 0, recentEvents: 0 };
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

  const categories = ["launch-critical", "communication", "management", "monitoring"];

  return (
    <div style={{ maxWidth: 1000, display: "flex", flexDirection: "column", gap: "2.5rem" }}>
      {/* Header */}
      <header style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <span style={{ fontSize: "1.75rem" }}>⚡</span>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.75rem", fontWeight: 700, color: "var(--fg)" }}>Admin Hub</h1>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.9rem" }}>StimaPulse platform management — visible only to you</p>
          </div>
        </div>

        {/* Quick stats strip */}
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
          {[
            { label: "Workspaces", value: stats.orgs },
            { label: "Waitlist", value: stats.waitlist },
            { label: "Subscribers", value: stats.subscribers },
            { label: "Audit Events", value: stats.recentEvents },
          ].map(stat => (
            <div key={stat.label} style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "8px", padding: "0.5rem 1.25rem", textAlign: "center", minWidth: 90 }}>
              <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--moss)" }}>{stat.value}</div>
              <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>{stat.label}</div>
            </div>
          ))}
        </div>
      </header>

      {/* Grouped cards */}
      {categories.map(cat => {
        const cards = ADMIN_CARDS.filter(c => c.category === cat);
        return (
          <section key={cat}>
            <h2 style={{ margin: "0 0 0.75rem", fontSize: "0.8rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)" }}>
              {CATEGORY_LABELS[cat]}
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "1rem" }}>
              {cards.map(card => (
                <Link
                  key={card.href}
                  href={card.href}
                  style={{ textDecoration: "none", display: "block" }}
                >
                  <div style={{
                    background: "var(--surface)",
                    border: `1px solid ${cat === "launch-critical" ? "#fca5a5" : "var(--line)"}`,
                    borderRadius: "var(--radius-lg, 12px)",
                    padding: "1.25rem",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.5rem",
                    transition: "box-shadow 0.15s",
                    cursor: "pointer",
                  }}>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                      <span style={{ fontSize: "1.5rem" }}>{card.icon}</span>
                      {card.badge && (
                        <span style={{ fontSize: "0.65rem", fontWeight: 700, background: card.badgeColor + "20", color: card.badgeColor, border: `1px solid ${card.badgeColor}40`, padding: "0.15rem 0.5rem", borderRadius: "999px" }}>
                          {card.badge}
                        </span>
                      )}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--fg)", fontSize: "0.95rem" }}>{card.title}</div>
                      <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.2rem", lineHeight: 1.4 }}>{card.description}</div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
