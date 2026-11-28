import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { resolveActor } from "@/lib/authz/membership";
import { OrganizationBrandingForm } from "./branding-form";

export const metadata = { title: "Organization settings" };

export default async function OrganizationSettingsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) redirect("/auth/sign-in");

  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || (actor.role !== "admin" && actor.role !== "owner")) {
    redirect("/workspace");
  }

  const rows = await db().select().from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  const org = rows[0];
  if (!org) redirect("/workspace");

  return (
    <main className="workspace-content organization-page">
      <header className="ws-header">
        <h1>Organization details</h1>
        <p className="ws-muted">Your name, logo, colour and contact details, as clients see them on proposals and reports.</p>
      </header>

      <section>
        <OrganizationBrandingForm organization={{ name: org.name, logoUrl: org.logoUrl, brandColor: org.brandColor,
          contactEmail: org.contactEmail, websiteUrl: org.websiteUrl, address: org.address }} />
      </section>
    </main>
  );
}
