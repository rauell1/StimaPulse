import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { apiUsage } from "@/db/schema";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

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
    <div style={{ maxWidth: 800, display: "flex", flexDirection: "column", gap: "2rem" }}>
      <header>
        <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.5rem", color: "var(--fg)" }}>AI & API Usage Tracking</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>Monitor token consumption for infrastructure costs.</p>
      </header>

      <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg, 12px)", overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem", textAlign: "left" }}>
          <thead>
            <tr style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--line)", color: "var(--muted)" }}>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Model</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Date</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Prompt Tokens</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Completion Tokens</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Total Tokens</th>
            </tr>
          </thead>
          <tbody>
            {usageLogs.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: "2rem", textAlign: "center", color: "var(--muted)" }}>No API usage recorded yet. Hook up the AI agent to log here.</td>
              </tr>
            ) : (
              usageLogs.map(log => (
                <tr key={log.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "0.75rem 1rem" }}>{log.model}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>{log.createdAt.toLocaleString()}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>{log.promptTokens}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>{log.completionTokens}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>{log.totalTokens}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
