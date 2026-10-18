import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, organizationMembers } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function DirectoryPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  let orgs: { id: string; name: string; domain: string | null; createdAt: Date; members: number }[] = [];
  try {
    orgs = await db().select({
      id: organizations.id,
      name: organizations.name,
      domain: organizations.emailDomain,
      createdAt: organizations.createdAt,
      members: sql<number>`count(${organizationMembers.authUserId})`,
    })
    .from(organizations)
    .leftJoin(organizationMembers, eq(organizations.id, organizationMembers.organizationId))
    .groupBy(organizations.id)
    .orderBy(desc(organizations.createdAt));
  } catch {
    // Render empty state on DB error
  }

  return (
    <div className="admin-page">
      <header>
        <h1>Directory</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>
          Every workspace with its member count and creation date.
        </p>
      </header>

      <div className="admin-table-scroll" style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg, 12px)", overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem", textAlign: "left" }}>
          <thead>
            <tr style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--line)", color: "var(--muted)" }}>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Workspace</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Domain</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Members</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Created</th>
            </tr>
          </thead>
          <tbody>
            {orgs.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ padding: "2rem", textAlign: "center", color: "var(--muted)" }}>No workspaces found.</td>
              </tr>
            ) : (
              orgs.map(org => (
                <tr key={org.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "0.75rem 1rem", fontWeight: 500, color: "var(--fg)" }}>{org.name}</td>
                  <td style={{ padding: "0.75rem 1rem", color: "var(--muted)" }}>{org.domain || "None"}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>{Number(org.members)}</td>
                  <td className="admin-nowrap" style={{ padding: "0.75rem 1rem" }}>{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(org.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
