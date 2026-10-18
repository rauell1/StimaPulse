import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { apiUsage } from "@/db/schema";
import { LocalTime } from "@/components/local-time";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

function tokens(value: string | number | null) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("en") : String(value);
}

export default async function UsagePage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  let usageLogs: typeof apiUsage.$inferSelect[] = [];
  try {
    usageLogs = await db().select().from(apiUsage).orderBy(desc(apiUsage.createdAt)).limit(100);
  } catch {
    // Table may not exist yet - page still renders with empty state
  }

  return (
    <div className="admin-page">
      <header>
        <h1>AI usage</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>Model IDs reflect provider responses when available. Token counts come from the provider; missing counts are shown as Not reported.</p>
      </header>

      <div className="admin-table-scroll" style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg, 12px)", overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem", textAlign: "left" }}>
          <thead>
            <tr style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--line)", color: "var(--muted)" }}>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Model</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Date</th>
              <th className="admin-num" style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Prompt tokens</th>
              <th className="admin-num" style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Reply tokens</th>
              <th className="admin-num" style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Total tokens</th>
            </tr>
          </thead>
          <tbody>
            {usageLogs.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: "2rem", textAlign: "center", color: "var(--muted)" }}>No completed AI responses have been recorded yet.</td>
              </tr>
            ) : (
              usageLogs.map(log => (
                <tr key={log.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "0.75rem 1rem" }}>{log.model}</td>
                  <td className="admin-nowrap" style={{ padding: "0.75rem 1rem" }}><LocalTime date={log.createdAt.toISOString()} /></td>
                  <td className="admin-num" style={{ padding: "0.75rem 1rem" }}>{log.promptTokens === "0" && log.completionTokens === "0" ? <span className="field-hint">Not reported</span> : tokens(log.promptTokens)}</td>
                  <td className="admin-num" style={{ padding: "0.75rem 1rem" }}>{log.promptTokens === "0" && log.completionTokens === "0" ? <span className="field-hint">Not reported</span> : tokens(log.completionTokens)}</td>
                  <td className="admin-num" style={{ padding: "0.75rem 1rem" }}>{log.promptTokens === "0" && log.completionTokens === "0" && log.totalTokens === "0" ? <span className="field-hint">Not reported</span> : tokens(log.totalTokens)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
