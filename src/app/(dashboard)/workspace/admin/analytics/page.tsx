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
    <div className="admin-page">
      <header>
        <h1>Analytics</h1>
        <p className="admin-lede">Key performance indicators and growth metrics.</p>
      </header>

      {stats.totalOrgs === null && (
        <div role="status" className="admin-status-box">
          Analytics are temporarily unavailable. No zero values have been substituted for missing data.
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="admin-kpi-grid">
        <div className="admin-panel">
          <div className="admin-kpi-label">Workspaces</div>
          <div className="admin-kpi-value">{stats.totalOrgs ?? "Unavailable"}</div>
          <div className="admin-kpi-foot is-positive">{stats.newOrgs === null ? "No data" : `+${stats.newOrgs} this week`}</div>
        </div>

        <div className="admin-panel">
          <div className="admin-kpi-label">Total users</div>
          <div className="admin-kpi-value">{stats.totalMembers ?? "Unavailable"}</div>
          <div className="admin-kpi-foot">Active members</div>
        </div>

        <div className="admin-panel">
          <div className="admin-kpi-label">Waitlist sign-ups</div>
          <div className="admin-kpi-value">{stats.totalWaitlist ?? "Unavailable"}</div>
          <div className="admin-kpi-foot is-positive">{stats.confirmedWaitlist === null ? "No data" : `${stats.confirmedWaitlist} confirmed emails`}</div>
        </div>

        <div className="admin-panel">
          <div className="admin-kpi-label">Calculation runs</div>
          <div className="admin-kpi-value">{stats.totalRuns ?? "Unavailable"}</div>
          <div className="admin-kpi-foot is-positive">{stats.newRuns === null ? "No data" : `+${stats.newRuns} this week`}</div>
        </div>
      </div>

      <div className="admin-analytics-grid">
        {/* Activity Chart */}
        <div className="admin-panel">
          <h3 className="admin-panel-title">Activity in the last 7 days</h3>
          <div className="admin-bars">
            {dailyRuns.map((d, i) => {
              // Bars are SVG geometry so their heights need no inline style; non-zero days keep a visible sliver.
              const height = d.count > 0 ? Math.max((d.count / maxDailyRuns) * 100, 2) : 0;
              return (
                <div key={i} className="admin-bar">
                  <span>{d.count}</span>
                  <svg viewBox="0 0 10 100" preserveAspectRatio="none" role="img" aria-label={`${d.count} runs`}>
                    <title>{`${d.count} runs`}</title>
                    <rect x="0" y={100 - height} width="10" height={height} />
                  </svg>
                </div>
              );
            })}
          </div>
          <div className="admin-bar-labels">
            {dailyRuns.map((d, i) => (
              <div key={i}>
                {d.day}
              </div>
            ))}
          </div>
        </div>

        {/* Secondary Metrics */}
        <div className="admin-stack">
          <div className="admin-panel is-grow">
            <h3 className="admin-panel-title is-tight">Waitlist confirmation rate</h3>
            <div className="admin-meter-head">
              <span>Confirmed emails</span>
              <span>{waitlistConversion === null ? "Unavailable" : `${waitlistConversion}%`}</span>
            </div>
            <progress className="admin-meter" max={100} value={waitlistConversion ?? 0} aria-label="Confirmed emails" />
          </div>

          <div className="admin-panel is-grow">
            <div className="admin-kpi-label">AI requests</div>
            <div className="admin-kpi-value is-small">{stats.aiCalls ?? "Unavailable"} {stats.aiCalls !== null && <span className="admin-kpi-unit">calls</span>}</div>
            <div className="admin-kpi-foot is-plain">All time</div>
          </div>
        </div>
      </div>
    </div>
  );
}
