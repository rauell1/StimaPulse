import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, organizationMembers, calculationRuns, apiUsage, sites } from "@/db/schema";
import { count, gte, sql } from "drizzle-orm";
import { logger } from "@/lib/observability/logger";
import { AdminKpi } from "../admin-ui";

export const dynamic = "force-dynamic";

function currentDate(): Date {
  return new Date();
}

interface AnalyticsStats {
  totalUsers: number | null;
  newUsers7d: number | null;
  verifiedUsers: number | null;
  totalOrgs: number | null;
  newOrgs: number | null;
  totalMembers: number | null;
  totalSites: number | null;
  totalRuns: number | null;
  newRuns: number | null;
  aiCalls: number | null;
  orgsWithSite: number | null;
  orgsWithRun: number | null;
}

interface RecentSignup {
  id: string;
  name: string;
  email: string;
  verified: boolean;
  createdAt: string;
  workspaces: number;
  runs: number;
}

interface TopAction {
  action: string;
  events: number;
  orgs: number;
}

function pct(part: number | null, total: number | null): number {
  if (!part || !total || total <= 0) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

export default async function AnalyticsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  const now = currentDate();
  const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const stats: AnalyticsStats = {
    totalUsers: null,
    newUsers7d: null,
    verifiedUsers: null,
    totalOrgs: null,
    newOrgs: null,
    totalMembers: null,
    totalSites: null,
    totalRuns: null,
    newRuns: null,
    aiCalls: null,
    orgsWithSite: null,
    orgsWithRun: null,
  };

  const dailyRuns: { day: string; count: number }[] = [];
  let recentSignups: RecentSignup[] = [];
  let topActions: TopAction[] = [];

  try {
    const [
      orgs,
      newOrgs,
      members,
      siteCount,
      runs,
      newRuns,
      dailyRunsResult,
      funnelResult,
    ] = await Promise.all([
      db().select({ value: count() }).from(organizations),
      db().select({ value: count() }).from(organizations).where(gte(organizations.createdAt, lastWeek)),
      db().select({ value: count() }).from(organizationMembers),
      db().select({ value: count() }).from(sites),
      db().select({ value: count() }).from(calculationRuns),
      db().select({ value: count() }).from(calculationRuns).where(gte(calculationRuns.createdAt, lastWeek)),
      db().execute(sql`SELECT DATE_TRUNC('day', created_at) AS day, COUNT(*)::int AS count FROM calculation_runs WHERE created_at >= NOW() - INTERVAL '7 days' GROUP BY day ORDER BY day ASC`),
      db().execute(sql`
        SELECT
          (SELECT COUNT(DISTINCT organization_id)::int FROM sites) AS orgs_with_site,
          (SELECT COUNT(DISTINCT organization_id)::int FROM calculation_runs) AS orgs_with_run
      `),
    ]);

    stats.totalOrgs = orgs[0]?.value ?? 0;
    stats.newOrgs = newOrgs[0]?.value ?? 0;
    stats.totalMembers = members[0]?.value ?? 0;
    stats.totalSites = siteCount[0]?.value ?? 0;
    stats.totalRuns = runs[0]?.value ?? 0;
    stats.newRuns = newRuns[0]?.value ?? 0;
    stats.orgsWithSite = Number(funnelResult.rows[0]?.orgs_with_site ?? 0);
    stats.orgsWithRun = Number(funnelResult.rows[0]?.orgs_with_run ?? 0);

    const dayMap = new Map<string, number>();
    for (const row of dailyRunsResult.rows || []) {
      const d = new Date(row.day as string);
      dayMap.set(d.toISOString().slice(0, 10), Number(row.count));
    }

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyRuns.push({
        day: d.toLocaleDateString("en-US", { weekday: "short" }),
        count: dayMap.get(key) || 0,
      });
    }
  } catch (err) {
    logger.error("admin analytics query failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  try {
    const [userSummary, signupRows] = await Promise.all([
      db().execute(sql`
        SELECT
          COUNT(*)::int AS total_users,
          COUNT(*) FILTER (WHERE "createdAt" >= NOW() - INTERVAL '7 days')::int AS new_users_7d,
          COUNT(*) FILTER (WHERE "emailVerified" = true)::int AS verified_users
        FROM neon_auth."user"
      `),
      db().execute(sql`
        SELECT
          u.id::text AS id,
          COALESCE(NULLIF(trim(u.name), ''), 'Unnamed') AS name,
          u.email,
          COALESCE(u."emailVerified", false) AS verified,
          u."createdAt" AS created_at,
          COUNT(DISTINCT m.organization_id)::int AS workspaces,
          COUNT(DISTINCT r.id)::int AS runs
        FROM neon_auth."user" u
        LEFT JOIN organization_members m ON m.auth_user_id = u.id::text
        LEFT JOIN calculation_runs r ON r.organization_id = m.organization_id
        GROUP BY u.id, u.name, u.email, u."emailVerified", u."createdAt"
        ORDER BY u."createdAt" DESC
        LIMIT 15
      `),
    ]);

    stats.totalUsers = Number(userSummary.rows[0]?.total_users ?? 0);
    stats.newUsers7d = Number(userSummary.rows[0]?.new_users_7d ?? 0);
    stats.verifiedUsers = Number(userSummary.rows[0]?.verified_users ?? 0);
    recentSignups = (signupRows.rows || []).map(row => ({
      id: String(row.id),
      name: String(row.name ?? "Unnamed"),
      email: String(row.email ?? ""),
      verified: Boolean(row.verified),
      createdAt: row.created_at ? new Date(String(row.created_at)).toISOString().slice(0, 16).replace("T", " ") : "n/a",
      workspaces: Number(row.workspaces ?? 0),
      runs: Number(row.runs ?? 0),
    }));
  } catch (err) {
    logger.warn("admin auth user analytics query unavailable", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  try {
    const [ai, actionsResult] = await Promise.all([
      db().select({ value: count() }).from(apiUsage),
      db().execute(sql`
        SELECT action, COUNT(*)::int AS events, COUNT(DISTINCT organization_id)::int AS orgs
        FROM audit_events
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY action
        ORDER BY events DESC
        LIMIT 10
      `),
    ]);
    stats.aiCalls = ai[0]?.value ?? 0;
    topActions = (actionsResult.rows || []).map(row => ({
      action: String(row.action ?? "unknown"),
      events: Number(row.events ?? 0),
      orgs: Number(row.orgs ?? 0),
    }));
  } catch (err) {
    logger.warn("admin AI/activity analytics query unavailable", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const maxDailyRuns = Math.max(...dailyRuns.map(d => d.count), 1);
  const verifiedPct = pct(stats.verifiedUsers, stats.totalUsers);
  const siteActivationPct = pct(stats.orgsWithSite, stats.totalOrgs);
  const runActivationPct = pct(stats.orgsWithRun, stats.totalOrgs);

  return (
    <div className="admin-page">
      <header>
        <h1>Analytics</h1>
        <p className="admin-lede">User sign-ups, workspace activation funnel, calculation activity, and feature usage.</p>
      </header>

      {stats.totalOrgs === null && (
        <div role="status" className="admin-status-box">
          Analytics are temporarily unavailable. No zero values have been substituted for missing data.
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="admin-kpi-grid">
        <AdminKpi
          label="Registered users"
          value={stats.totalUsers ?? stats.totalMembers ?? "Unavailable"}
          footTone="positive"
          foot={stats.newUsers7d === null ? "Active members" : `+${stats.newUsers7d} in last 7 days (${verifiedPct}% verified)`}
        />
        <AdminKpi
          label="Workspaces"
          value={stats.totalOrgs ?? "Unavailable"}
          footTone="positive"
          foot={stats.newOrgs === null ? "No data" : `+${stats.newOrgs} this week`}
        />
        <AdminKpi
          label="Calculation runs"
          value={stats.totalRuns ?? "Unavailable"}
          footTone="positive"
          foot={stats.newRuns === null ? "No data" : `+${stats.newRuns} this week across ${stats.totalSites ?? 0} sites`}
        />
        <AdminKpi
          label="AI assistant calls"
          value={stats.aiCalls ?? "Unavailable"}
          footTone="plain"
          foot="All time"
        />
      </div>

      <div className="admin-analytics-grid">
        {/* Activity Chart */}
        <div className="admin-panel">
          <h3 className="admin-panel-title">Calculation runs in the last 7 days</h3>
          <div className="admin-bars">
            {dailyRuns.map((d, i) => {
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
              <div key={i}>{d.day}</div>
            ))}
          </div>
        </div>

        {/* Product Activation Funnel */}
        <div className="admin-stack">
          <div className="admin-panel is-grow">
            <h3 className="admin-panel-title is-tight">Activation funnel</h3>
            <div className="admin-stack-sm">
              <div>
                <div className="admin-meter-head">
                  <span>Email verified</span>
                  <span>{verifiedPct}% ({stats.verifiedUsers ?? 0}/{stats.totalUsers ?? 0})</span>
                </div>
                <progress className="admin-meter" max={100} value={verifiedPct} aria-label="Email verified rate" />
              </div>
              <div>
                <div className="admin-meter-head">
                  <span>Workspaces with a site</span>
                  <span>{siteActivationPct}% ({stats.orgsWithSite ?? 0}/{stats.totalOrgs ?? 0})</span>
                </div>
                <progress className="admin-meter" max={100} value={siteActivationPct} aria-label="Workspaces with a site" />
              </div>
              <div>
                <div className="admin-meter-head">
                  <span>Workspaces with a run</span>
                  <span>{runActivationPct}% ({stats.orgsWithRun ?? 0}/{stats.totalOrgs ?? 0})</span>
                </div>
                <progress className="admin-meter" max={100} value={runActivationPct} aria-label="Workspaces with a calculation run" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Signups Table */}
      <section className="admin-panel">
        <div className="admin-card-head">
          <h3 className="admin-panel-title is-tight">Recent sign-ups (latest 15)</h3>
          <Link href="/workspace/admin/directory" className="admin-quiet-link">Full user directory</Link>
        </div>
        <div className="admin-table-card is-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Status</th>
                <th scope="col" className="is-num">Workspaces</th>
                <th scope="col" className="is-num">Runs</th>
                <th scope="col">Signed up (UTC)</th>
              </tr>
            </thead>
            <tbody>
              {recentSignups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="admin-table-empty">No registered users found yet.</td>
                </tr>
              ) : (
                recentSignups.map(user => (
                  <tr key={user.id}>
                    <td>
                      <div className="is-strong">{user.name}</div>
                      <div className="admin-cell-sub">{user.email}</div>
                    </td>
                    <td>
                      <span className={`admin-pill ${user.verified ? "is-ok" : "is-warn"}`}>
                        {user.verified ? "Verified" : "Unverified"}
                      </span>
                    </td>
                    <td className="is-num">{user.workspaces}</td>
                    <td className="is-num">{user.runs}</td>
                    <td className="is-nowrap is-muted">{user.createdAt}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Top Product Feature Activity */}
      <section className="admin-panel">
        <h3 className="admin-panel-title is-tight">Top workspace activity (last 30 days)</h3>
        <div className="admin-table-card is-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col" className="is-num">Events</th>
                <th scope="col" className="is-num">Workspaces</th>
              </tr>
            </thead>
            <tbody>
              {topActions.length === 0 ? (
                <tr>
                  <td colSpan={3} className="admin-table-empty">No workspace audit events recorded in the last 30 days.</td>
                </tr>
              ) : (
                topActions.map(row => (
                  <tr key={row.action}>
                    <td className="is-strong">{row.action}</td>
                    <td className="is-num">{row.events}</td>
                    <td className="is-num">{row.orgs}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="admin-note">
          For public page views, top Kenyan county guides, and traffic sources, enable cookieless Cloudflare Web Analytics on the stimapulse.com zone in your Cloudflare dashboard.
        </p>
      </section>
    </div>
  );
}
