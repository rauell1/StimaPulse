import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, organizationMembers, waitlistEntries, emailSubscribers, calculationRuns, apiUsage } from "@/db/schema";
import { count, gte, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!isSuperAdmin(session.user.email)) redirect("/workspace");

  const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  let stats = {
    totalOrgs: 0, newOrgs: 0,
    totalMembers: 0,
    totalWaitlist: 0, confirmedWaitlist: 0,
    subscribers: 0,
    totalRuns: 0, newRuns: 0,
    aiCalls: 0
  };

  try {
    const [
      orgs, newOrgs, members, waitlist, confWaitlist, subs, runs, newRuns
    ] = await Promise.all([
      db().select({ value: count() }).from(organizations),
      db().select({ value: count() }).from(organizations).where(gte(organizations.createdAt, lastWeek)),
      db().select({ value: count() }).from(organizationMembers),
      db().select({ value: count() }).from(waitlistEntries),
      db().select({ value: count() }).from(waitlistEntries).where(eq(waitlistEntries.status, "confirmed")),
      db().select({ value: count() }).from(emailSubscribers).where(eq(emailSubscribers.status, "subscribed")),
      db().select({ value: count() }).from(calculationRuns),
      db().select({ value: count() }).from(calculationRuns).where(gte(calculationRuns.createdAt, lastWeek)),
    ]);
    
    stats.totalOrgs = orgs[0]?.value ?? 0;
    stats.newOrgs = newOrgs[0]?.value ?? 0;
    stats.totalMembers = members[0]?.value ?? 0;
    stats.totalWaitlist = waitlist[0]?.value ?? 0;
    stats.confirmedWaitlist = confWaitlist[0]?.value ?? 0;
    stats.subscribers = subs[0]?.value ?? 0;
    stats.totalRuns = runs[0]?.value ?? 0;
    stats.newRuns = newRuns[0]?.value ?? 0;
  } catch (err) {
    console.error(err);
  }

  try {
    const ai = await db().select({ value: count() }).from(apiUsage);
    stats.aiCalls = ai[0]?.value ?? 0;
  } catch {
    // ignore if table not present
  }

  const waitlistConversion = stats.totalWaitlist > 0 ? Math.round((stats.confirmedWaitlist / stats.totalWaitlist) * 100) : 0;

  return (
    <div style={{ maxWidth: 1000, display: "flex", flexDirection: "column", gap: "2rem" }}>
      <header>
        <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.5rem", color: "var(--fg)" }}>Platform Analytics</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>Key performance indicators for your platform.</p>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1rem" }}>
        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "var(--radius-lg, 12px)", border: "1px solid var(--line)" }}>
          <div style={{ fontSize: "2.5rem", fontWeight: 700, color: "var(--moss)" }}>{stats.totalOrgs}</div>
          <div style={{ color: "var(--muted)", fontWeight: 500 }}>Workspaces</div>
          <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.5rem" }}>+{stats.newOrgs} this week</div>
        </div>

        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "var(--radius-lg, 12px)", border: "1px solid var(--line)" }}>
          <div style={{ fontSize: "2.5rem", fontWeight: 700, color: "var(--moss)" }}>{stats.totalMembers}</div>
          <div style={{ color: "var(--muted)", fontWeight: 500 }}>Total Users</div>
        </div>

        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "var(--radius-lg, 12px)", border: "1px solid var(--line)" }}>
          <div style={{ fontSize: "2.5rem", fontWeight: 700, color: "var(--moss)" }}>{stats.totalWaitlist}</div>
          <div style={{ color: "var(--muted)", fontWeight: 500 }}>Waitlist Signups</div>
          <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.5rem" }}>{stats.confirmedWaitlist} confirmed emails</div>
        </div>

        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "var(--radius-lg, 12px)", border: "1px solid var(--line)" }}>
          <div style={{ fontSize: "2.5rem", fontWeight: 700, color: "var(--moss)" }}>{stats.subscribers}</div>
          <div style={{ color: "var(--muted)", fontWeight: 500 }}>Newsletter Subscribers</div>
        </div>

        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "var(--radius-lg, 12px)", border: "1px solid var(--line)" }}>
          <div style={{ fontSize: "2.5rem", fontWeight: 700, color: "var(--moss)" }}>{stats.totalRuns}</div>
          <div style={{ color: "var(--muted)", fontWeight: 500 }}>Calculation Runs</div>
          <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.5rem" }}>+{stats.newRuns} this week</div>
        </div>

        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "var(--radius-lg, 12px)", border: "1px solid var(--line)" }}>
          <div style={{ fontSize: "2.5rem", fontWeight: 700, color: "var(--moss)" }}>{stats.aiCalls}</div>
          <div style={{ color: "var(--muted)", fontWeight: 500 }}>AI API Calls</div>
        </div>
      </div>

      <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "var(--radius-lg, 12px)", border: "1px solid var(--line)", marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 1rem", fontSize: "1rem" }}>Platform Health Summary</h3>
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem", fontSize: "0.875rem", fontWeight: 500 }}>
            <span>Waitlist Conversion Rate</span>
            <span>{waitlistConversion}%</span>
          </div>
          <div style={{ height: "8px", background: "var(--line)", borderRadius: "4px", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${waitlistConversion}%`, background: "var(--moss)", borderRadius: "4px" }}></div>
          </div>
        </div>
      </div>
    </div>
  );
}
