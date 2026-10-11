import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, organizationMembers, waitlistEntries, emailSubscribers, calculationRuns, apiUsage } from "@/db/schema";
import { count, gte, eq, sql } from "drizzle-orm";
import { logger } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";

function currentDate(): Date {
  return new Date();
}

interface AnalyticsStats {
  totalOrgs: number | null;
  newOrgs: number | null;
  totalMembers: number | null;
  totalWaitlist: number | null;
  confirmedWaitlist: number | null;
  subscribers: number | null;
  totalRuns: number | null;
  newRuns: number | null;
  aiCalls: number | null;
}

export default async function AnalyticsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  const now = currentDate();
  const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const stats: AnalyticsStats = {
    totalOrgs: null, newOrgs: null,
    totalMembers: null,
    totalWaitlist: null, confirmedWaitlist: null,
    subscribers: null,
    totalRuns: null, newRuns: null,
    aiCalls: null,
  };

  const dailyRuns: { day: string; count: number }[] = [];

  try {
    const [
      orgs, newOrgs, members, waitlist, confWaitlist, subs, runs, newRuns, dailyRunsResult
    ] = await Promise.all([
      db().select({ value: count() }).from(organizations),
      db().select({ value: count() }).from(organizations).where(gte(organizations.createdAt, lastWeek)),
      db().select({ value: count() }).from(organizationMembers),
      db().select({ value: count() }).from(waitlistEntries),
      db().select({ value: count() }).from(waitlistEntries).where(eq(waitlistEntries.status, "confirmed")),
      db().select({ value: count() }).from(emailSubscribers).where(eq(emailSubscribers.status, "subscribed")),
      db().select({ value: count() }).from(calculationRuns),
      db().select({ value: count() }).from(calculationRuns).where(gte(calculationRuns.createdAt, lastWeek)),
      db().execute(sql`SELECT DATE_TRUNC('day', created_at) as day, COUNT(*) as count FROM calculation_runs WHERE created_at >= NOW() - INTERVAL '7 days' GROUP BY day ORDER BY day ASC`),
    ]);
    
    stats.totalOrgs = orgs[0]?.value ?? 0;
    stats.newOrgs = newOrgs[0]?.value ?? 0;
    stats.totalMembers = members[0]?.value ?? 0;
    stats.totalWaitlist = waitlist[0]?.value ?? 0;
    stats.confirmedWaitlist = confWaitlist[0]?.value ?? 0;
    stats.subscribers = subs[0]?.value ?? 0;
    stats.totalRuns = runs[0]?.value ?? 0;
    stats.newRuns = newRuns[0]?.value ?? 0;

    // Process daily runs into last 7 days array
    const dayMap = new Map<string, number>();
    for (const row of (dailyRunsResult.rows || [])) {
      const d = new Date(row.day as string);
      dayMap.set(d.toISOString().slice(0, 10), Number(row.count));
    }
    
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyRuns.push({
        day: d.toLocaleDateString("en-US", { weekday: "short" }),
        count: dayMap.get(key) || 0
      });
    }

  } catch (err) {
    logger.error("admin analytics query failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  try {
    const ai = await db().select({ value: count() }).from(apiUsage);
    stats.aiCalls = ai[0]?.value ?? 0;
  } catch (err) {
    logger.warn("admin AI usage query unavailable", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const waitlistConversion = stats.totalWaitlist !== null && stats.confirmedWaitlist !== null
    ? stats.totalWaitlist > 0
      ? Math.round((stats.confirmedWaitlist / stats.totalWaitlist) * 100)
      : 0
    : null;
  const maxDailyRuns = Math.max(...dailyRuns.map(d => d.count), 1); // prevent div by 0

  return (
    <div style={{ padding: "2rem", maxWidth: 1100, margin: "0 auto", display: "flex", flexDirection: "column", gap: "2.5rem" }}>
      <header>
        <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.5rem", fontWeight: 600, color: "var(--fg)" }}>Platform Analytics</h1>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.95rem" }}>Key performance indicators and growth metrics.</p>
      </header>

      {stats.totalOrgs === null && (
        <div role="status" style={{ padding: "1rem", border: "1px solid var(--warning)", borderRadius: "8px", background: "var(--surface)" }}>
          Analytics are temporarily unavailable. No zero values have been substituted for missing data.
        </div>
      )}

      {/* Primary KPI Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%,240px), 1fr))", gap: "1rem" }}>
        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line)" }}>
          <div style={{ color: "var(--muted)", fontWeight: 500, fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.5rem" }}>Workspaces</div>
          <div style={{ fontSize: "2rem", fontWeight: 600, color: "var(--fg)" }}>{stats.totalOrgs ?? "Unavailable"}</div>
          <div style={{ fontSize: "0.8rem", color: "var(--moss)", marginTop: "0.5rem", fontWeight: 500 }}>{stats.newOrgs === null ? "No data" : `+${stats.newOrgs} this week`}</div>
        </div>

        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line)" }}>
          <div style={{ color: "var(--muted)", fontWeight: 500, fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.5rem" }}>Total Users</div>
          <div style={{ fontSize: "2rem", fontWeight: 600, color: "var(--fg)" }}>{stats.totalMembers ?? "Unavailable"}</div>
          <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.5rem", fontWeight: 500 }}>Active members</div>
        </div>

        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line)" }}>
          <div style={{ color: "var(--muted)", fontWeight: 500, fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.5rem" }}>Waitlist Signups</div>
          <div style={{ fontSize: "2rem", fontWeight: 600, color: "var(--fg)" }}>{stats.totalWaitlist ?? "Unavailable"}</div>
          <div style={{ fontSize: "0.8rem", color: "var(--moss)", marginTop: "0.5rem", fontWeight: 500 }}>{stats.confirmedWaitlist === null ? "No data" : `${stats.confirmedWaitlist} confirmed emails`}</div>
        </div>

        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line)" }}>
          <div style={{ color: "var(--muted)", fontWeight: 500, fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.5rem" }}>Calculation Runs</div>
          <div style={{ fontSize: "2rem", fontWeight: 600, color: "var(--fg)" }}>{stats.totalRuns ?? "Unavailable"}</div>
          <div style={{ fontSize: "0.8rem", color: "var(--moss)", marginTop: "0.5rem", fontWeight: 500 }}>{stats.newRuns === null ? "No data" : `+${stats.newRuns} this week`}</div>
        </div>
      </div>

      <div className="admin-analytics-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: "1.5rem" }}>
        {/* Activity Chart */}
        <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line)" }}>
          <h3 style={{ margin: "0 0 1.5rem", fontSize: "0.95rem", fontWeight: 600, color: "var(--fg)" }}>Activity (Last 7 Days)</h3>
          <div style={{ display: "flex", alignItems: "flex-end", gap: "1rem", height: 180, borderBottom: "1px solid var(--line)", paddingBottom: "0.5rem" }}>
            {dailyRuns.map((d, i) => (
              <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
                <div style={{ 
                  width: "100%", 
                  maxWidth: 40,
                  height: `${(d.count / maxDailyRuns) * 100}%`, 
                  minHeight: d.count > 0 ? "4px" : "0",
                  background: "var(--moss)", 
                  borderRadius: "4px 4px 0 0",
                  transition: "height 0.3s ease"
                }} title={`${d.count} runs`} />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem", paddingTop: "0.5rem" }}>
            {dailyRuns.map((d, i) => (
              <div key={i} style={{ flex: 1, textAlign: "center", fontSize: "0.75rem", color: "var(--muted)" }}>
                {d.day}
              </div>
            ))}
          </div>
        </div>

        {/* Secondary Metrics */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line)", flex: 1 }}>
            <h3 style={{ margin: "0 0 1rem", fontSize: "0.95rem", fontWeight: 600, color: "var(--fg)" }}>Waitlist Conversion</h3>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem", fontSize: "0.85rem", fontWeight: 500 }}>
              <span style={{ color: "var(--muted)" }}>Confirmed Emails</span>
              <span>{waitlistConversion === null ? "Unavailable" : `${waitlistConversion}%`}</span>
            </div>
            <div style={{ height: "6px", background: "var(--line)", borderRadius: "3px", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${waitlistConversion ?? 0}%`, background: "var(--moss)", borderRadius: "3px" }} />
            </div>
          </div>

          <div style={{ background: "var(--surface)", padding: "1.5rem", borderRadius: "8px", border: "1px solid var(--line)", flex: 1 }}>
            <div style={{ color: "var(--muted)", fontWeight: 500, fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.5rem" }}>AI & API Usage</div>
            <div style={{ fontSize: "1.5rem", fontWeight: 600, color: "var(--fg)" }}>{stats.aiCalls ?? "Unavailable"} {stats.aiCalls !== null && <span style={{ fontSize: "0.9rem", color: "var(--muted)", fontWeight: 400 }}>calls</span>}</div>
            <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.25rem" }}>Total infrastructure requests</div>
          </div>
        </div>
      </div>
    </div>
  );
}
