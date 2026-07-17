import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";

export const dynamic = "force-dynamic";

export const metadata = { title: "Projects | SafariCharge V2" };

export default async function ProjectsPage() {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null;

  const canCreate = organization.role !== "viewer";
  const siteList = await listSites(organization.id);
  const marketLabel = (code: string) =>
    SUPPORTED_MARKETS.find((m) => m.countryCode === code)?.label ?? code;

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Projects
        </p>
        <h1>Sites and scenarios.</h1>
      </header>

      {canCreate && (
        <section className="ws-card" aria-label="Add a site">
          <h2>Add a site</h2>
          <NewSiteForm />
        </section>
      )}

      <section aria-label="Sites">
        {siteList.length === 0 ? (
          <div className="ws-empty">
            <h2>No sites yet.</h2>
            <p className="ws-muted">
              {canCreate
                ? "Add your first site above — a site holds its scenarios, assumptions, and calculation history."
                : "Your role is view-only; ask an organization member to add the first site."}
            </p>
          </div>
        ) : (
          <ul className="ws-site-list">
            {siteList.map((site) => (
              <li key={site.id}>
                <div>
                  <h3>{site.name}</h3>
                  <p className="ws-muted">
                    {marketLabel(site.countryCode)} · {site.timezone}
                  </p>
                </div>
                <span className="ws-badge">
                  {site.scenarioCount}{" "}
                  {site.scenarioCount === 1 ? "scenario" : "scenarios"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
