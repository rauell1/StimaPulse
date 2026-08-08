import { Suspense } from "react";
import Link from "next/link";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { listScenarios } from "@/features/workspace/scenario-queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { NewSiteForm } from "@/features/workspace/components/new-site-form";
import { SiteSystemsForm } from "@/features/workspace/components/site-systems-form";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";

export const dynamic = "force-dynamic";

export const metadata = { title: "Projects | SafariCharge V2.1" };

function ProjectsSkeleton() {
  return (
    <section aria-label="Loading projects" className="ws-card">
      <h2>Scenarios</h2>
      <p className="ws-muted">Loading saved scenarios and sites...</p>
    </section>
  );
}

async function ProjectsListContent({
  organizationId,
  cursor,
  compareWith,
  canCreate,
}: {
  organizationId: string;
  cursor?: string;
  compareWith?: string;
  canCreate: boolean;
}) {
  const listsResult = await safeQuery("projects lists", () =>
    Promise.all([
      listSites(organizationId),
      listScenarios(organizationId, cursor),
    ]),
  );
  if (!listsResult.ok) return <DegradedNotice />;
  const [siteList, scenarioPage] = listsResult.data;
  const marketLabel = (code: string) =>
    SUPPORTED_MARKETS.find((m) => m.countryCode === code)?.label ?? code;
  const systemsFor = (site: {
    solarEnabled: boolean;
    evChargingEnabled: boolean;
    gridEnabled: boolean;
    waterPumpingEnabled: boolean;
  }) => [
    site.solarEnabled ? "Solar" : null,
    site.evChargingEnabled ? "EV" : null,
    site.gridEnabled ? "Grid" : null,
    site.waterPumpingEnabled ? "Borehole" : null,
  ].filter((system): system is string => Boolean(system));

  return (
    <>
      <section aria-label="Scenarios" className="ws-card">
        <h2>Scenarios</h2>
        {compareWith && (
          <p className="plan-step-note" role="status">
            Comparing - pick the second scenario below, or{" "}
            <Link href="/workspace/projects">cancel</Link>.
          </p>
        )}
        {scenarioPage.items.length === 0 ? (
          <p className="ws-muted">
            No saved scenarios yet. Walk the <Link href="/workspace/plan">Plan</Link>{" "}
            and save your first one - each save keeps a versioned assumption
            set and an immutable preview run.
          </p>
        ) : (
          <ul className="ws-site-list">
            {scenarioPage.items.map((s) => (
              <li key={s.id}>
                <div>
                  <h3>
                    <Link href={`/workspace/projects/${s.id}`}>{s.name}</Link>
                  </h3>
                  <p className="ws-muted">
                    {s.siteName} · v{s.assumptionVersion ?? "-"} · {s.status}
                  </p>
                  <div className="site-system-badges">
                    {systemsFor(s).map((system) => (
                      <span className="ws-badge" key={system}>{system}</span>
                    ))}
                  </div>
                </div>
                {compareWith && compareWith !== s.id ? (
                  <Link
                    className="ws-badge"
                    href={`/workspace/projects/compare?a=${compareWith}&b=${s.id}`}
                  >
                    Compare with this
                  </Link>
                ) : compareWith === s.id ? (
                  <span className="ws-badge">selected</span>
                ) : (
                  <Link className="ws-badge" href={`/workspace/projects?compare=${s.id}`}>
                    Compare…
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
        {scenarioPage.nextCursor && (
          <p>
            <Link
              className="text-link"
              href={`/workspace/projects?cursor=${encodeURIComponent(scenarioPage.nextCursor)}${compareWith ? `&compare=${compareWith}` : ""}`}
            >
              Older scenarios →
            </Link>
          </p>
        )}
      </section>

      <section aria-label="Sites">
        {siteList.length === 0 ? (
          <div className="ws-empty">
            <h2>No sites yet.</h2>
            <p className="ws-muted">
              {canCreate
                ? "Add your first site above - a site holds its scenarios, assumptions, and calculation history."
                : "Your role is view-only; ask an organization member to add the first site."}
            </p>
          </div>
        ) : (
          <ul className="ws-site-list site-data-list">
            {siteList.map((site) => (
              <li key={site.id}>
                <div>
                  <h3>{site.name}</h3>
                  <p className="ws-muted">
                    {marketLabel(site.countryCode)} · {site.timezone}
                  </p>
                  <div className="site-system-badges">
                    {systemsFor(site).map((system) => (
                      <span className="ws-badge" key={system}>{system}</span>
                    ))}
                  </div>
                  {canCreate && <SiteSystemsForm site={site} />}
                </div>
                <div className="site-data-links">
                  {(site.gridEnabled || site.solarEnabled || site.evChargingEnabled) && (
                    <Link href="/workspace/plan">Energy planning ({site.scenarioCount})</Link>
                  )}
                  {site.waterPumpingEnabled && <Link href="/workspace/water">Borehole data</Link>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string; compare?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) return null;

  const params = await searchParams;
  const canCreate = organization.role !== "viewer";

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Projects
        </p>
        <h1>Sites and scenarios.</h1>
      </header>

      {canCreate && (
        <section className="ws-card site-wizard-card" aria-label="Add a site">
          <div className="site-wizard-card-header">
            <div>
              <h2>Add a site</h2>
              <p className="ws-muted">Each site holds its own scenarios, assumptions and infrastructure records.</p>
            </div>
          </div>
          <NewSiteForm />
        </section>
      )}

      <Suspense fallback={<ProjectsSkeleton />}>
        <ProjectsListContent
          organizationId={organization.id}
          cursor={params.cursor}
          compareWith={params.compare}
          canCreate={canCreate}
        />
      </Suspense>
    </main>
  );
}
