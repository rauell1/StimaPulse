import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { resolveActor } from "@/lib/authz/membership";
import { saveOrganizationBranding } from "./actions";

export const metadata = { title: "Organization Settings" };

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

  return (
    <main className="workspace-content">
      <header>
        <p className="eyebrow"><span /> Settings</p>
        <h1>Organization details</h1>
        <p className="ws-muted">Manage your organization&apos;s brand and contact information used on proposals and reports.</p>
      </header>
      
      <section className="ws-card">
        <form action={saveOrganizationBranding} className="ws-form">
          <div className="ws-field">
            <label htmlFor="name">Organization Name</label>
            <input id="name" name="name" type="text" defaultValue={org.name} required />
          </div>
          
          <div className="ws-field">
            <label htmlFor="logoUrl">Logo URL (optional)</label>
            <input id="logoUrl" name="logoUrl" type="url" defaultValue={org.logoUrl || ""} placeholder="https://example.com/logo.png" />
            <p className="field-hint">A public URL to your organization&apos;s logo.</p>
          </div>
          
          <div className="ws-field">
            <label htmlFor="brandColor">Brand Color (optional)</label>
            <input id="brandColor" name="brandColor" type="color" defaultValue={org.brandColor || "#1b4f35"} />
          </div>

          <div className="ws-field">
            <label htmlFor="contactEmail">Contact Email (optional)</label>
            <input id="contactEmail" name="contactEmail" type="email" defaultValue={org.contactEmail || ""} />
          </div>
          
          <div className="ws-field">
            <label htmlFor="websiteUrl">Website URL (optional)</label>
            <input id="websiteUrl" name="websiteUrl" type="url" defaultValue={org.websiteUrl || ""} />
          </div>
          
          <div className="ws-field">
            <label htmlFor="address">Physical Address (optional)</label>
            <textarea id="address" name="address" defaultValue={org.address || ""} rows={3} />
          </div>
          
          <div className="ws-form-actions">
            <button type="submit" className="primary-button">Save changes</button>
          </div>
        </form>
      </section>
    </main>
  );
}
