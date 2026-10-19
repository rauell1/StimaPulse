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
        <p className="admin-lede">
          Every workspace with its member count and creation date.
        </p>
      </header>

      <div className="admin-table-scroll admin-table-card is-scroll">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Workspace</th>
              <th>Domain</th>
              <th>Members</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {orgs.length === 0 ? (
              <tr>
                <td colSpan={4} className="admin-table-empty">No workspaces found.</td>
              </tr>
            ) : (
              orgs.map(org => (
                <tr key={org.id}>
                  <td className="is-strong">{org.name}</td>
                  <td className="is-muted">{org.domain || "None"}</td>
                  <td>{Number(org.members)}</td>
                  <td className="admin-nowrap">{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(org.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
