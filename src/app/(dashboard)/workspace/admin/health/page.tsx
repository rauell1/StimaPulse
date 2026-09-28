import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { sql, isNull } from "drizzle-orm";
import { serverEnv } from "@/lib/config/env";
import { LocalTime } from "@/components/local-time";

export const dynamic = "force-dynamic";

async function checkDatabase(): Promise<{ status: "ok" | "error"; latencyMs: number }> {
  const start = performance.now();
  try {
    await db().execute(sql`SELECT 1`);
    return { status: "ok", latencyMs: Math.round(performance.now() - start) };
  } catch {
    return { status: "error", latencyMs: 0 };
  }
}

export default async function HealthPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  const env = serverEnv();
  
  const { status: dbStatus, latencyMs: dbLatency } = await checkDatabase();

  let queueDetails = "Queue query unavailable";
  let queueStatus = "error";
  try {
    const [queue] = await db().select({
      overdueScans: sql<number>`count(*) filter (where scan_status in ('pending', 'scanning') and created_at < now() - interval '10 minutes')::int`,
      failedScans: sql<number>`count(*) filter (where scan_status = 'failed')::int`,
      failedAnalysis: sql<number>`count(*) filter (where analysis_status = 'failed' or (analysis_status = 'processing' and analysis_started_at < now() - interval '4 minutes'))::int`,
    }).from(uploadedAssets).where(isNull(uploadedAssets.deletedAt));
    queueDetails = `Overdue scans: ${queue.overdueScans}; failed scans: ${queue.failedScans}; failed/interrupted analyses: ${queue.failedAnalysis}. Check the scanner task and provider before retrying.`;
    queueStatus = queue.overdueScans + queue.failedScans + queue.failedAnalysis > 0 ? "warning" : "ok";
  } catch { /* Keep dependency failure visible without leaking database errors. */ }
  const checks = [
    { name: "Document jobs", status: queueStatus, details: queueDetails },
    { name: "Neon PostgreSQL", status: dbStatus, details: dbStatus === "ok" ? `${dbLatency}ms latency` : "Unreachable" },
    { name: "NVIDIA AI API", status: env.NVIDIA_API_KEY ? "ok" : "error", details: env.NVIDIA_API_KEY ? "Configured" : "NOT SET - required for AI" },
    { name: "Resend Email", status: env.RESEND_API_KEY ? "ok" : "warning", details: env.RESEND_API_KEY ? "Configured" : "NOT SET - emails will skip" },
    { name: "Redis (Upstash)", status: env.UPSTASH_REDIS_REST_URL ? "ok" : "error", details: env.UPSTASH_REDIS_REST_URL ? "Configured" : "NOT SET - required for rate limits" },
    { name: "QStash (Jobs)", status: env.QSTASH_TOKEN ? "ok" : "warning", details: env.QSTASH_TOKEN ? "Configured" : "NOT SET - fallback to inline jobs" },
    { name: "App Base URL", status: env.APP_BASE_URL ? "ok" : "warning", details: env.APP_BASE_URL ? "Configured" : "NOT SET - email links may break" },
  ];

  return (
    <div style={{ maxWidth: 1000, display: "flex", flexDirection: "column", gap: "2rem" }}>
      <header>
        <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.5rem", color: "var(--fg)" }}>Environment Health</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>Database connectivity and configuration presence. Configured credentials do not prove service availability.</p>
        <p style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.5rem" }}>Last checked: <LocalTime date={new Date().toISOString()} /></p>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "1rem" }}>
        {checks.map(check => {
          const bg = check.status === "ok" ? "#dcfce7" : check.status === "warning" ? "#fef9c3" : "#fee2e2";
          const fg = check.status === "ok" ? "#166534" : check.status === "warning" ? "#854d0e" : "#991b1b";
          return (
            <div key={check.name} style={{ background: bg, color: fg, padding: "1.25rem", borderRadius: "var(--radius-lg, 12px)", border: `1px solid ${fg}40` }}>
              <div style={{ fontWeight: 700, marginBottom: "0.5rem" }}>{check.name}</div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem", fontWeight: 600 }}>
                <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: fg }}></span>
                {check.status.toUpperCase()}
              </div>
              <div style={{ fontSize: "0.8rem", marginTop: "0.5rem", opacity: 0.9 }}>{check.details}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
