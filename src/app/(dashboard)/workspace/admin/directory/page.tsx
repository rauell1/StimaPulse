import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations, organizationMembers } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { impersonateOrgAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function DirectoryPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!isSuperAdmin(session.user.email)) redirect("/workspace");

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
    <div style={{ maxWidth: 900, display: "flex", flexDirection: "column", gap: "2rem" }}>
      <header>
        <h1 style={{ margin: "0 0 0.5rem", fontSize: "1.5rem", color: "var(--fg)" }}>User & Workspace Directory</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>
          Master list of workspaces. Click <strong>Login As User</strong> to browse any workspace as that tenant for debugging.
        </p>
      </header>

      <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg, 12px)", overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem", textAlign: "left" }}>
          <thead>
            <tr style={{ background: "var(--surface-muted)", borderBottom: "1px solid var(--line)", color: "var(--muted)" }}>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Workspace</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Domain</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Members</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>Created</th>
              <th style={{ padding: "0.75rem 1rem", fontWeight: 600, textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {orgs.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: "2rem", textAlign: "center", color: "var(--muted)" }}>No workspaces found.</td>
              </tr>
            ) : (
              orgs.map(org => (
                <tr key={org.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "0.75rem 1rem", fontWeight: 500, color: "var(--fg)" }}>{org.name}</td>
                  <td style={{ padding: "0.75rem 1rem", color: "var(--muted)" }}>{org.domain || "N/A"}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>{Number(org.members)}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>{org.createdAt.toISOString().slice(0, 10)}</td>
                  <td style={{ padding: "0.75rem 1rem", textAlign: "right" }}>
                    <form action={impersonateOrgAction.bind(null, org.id)}>
                      <button
                        type="submit"
                        style={{
                          background: "var(--moss)",
                          color: "#fff",
                          border: "none",
                          padding: "0.35rem 0.9rem",
                          borderRadius: "4px",
                          fontSize: "0.8rem",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Login As User
                      </button>
                    </form>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
