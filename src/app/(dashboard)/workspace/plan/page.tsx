import Link from "next/link";
import { permanentRedirect, redirect } from "next/navigation";
import { getWorkspaceContext, listSites } from "@/features/workspace/queries";
import { listApprovedTariffs } from "@/features/decision-platform/queries";
import { PlanStepper } from "@/features/workspace/components/plan-stepper";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import {
  enabledSystemIds,
  hasEnergySystems,
  isEnergySystem,
  systemById,
} from "@/features/workspace/systems";
import { solarProviderCapabilities } from "@/lib/solar/google-solar";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { eq, desc } from "drizzle-orm";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";

import { LevelEyebrow, LevelStepBack } from "@/features/workspace/components/level-badge";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Full assessment" };

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string; site?: string }>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");

  const params = await searchParams;
  if (params.scenario) {
    permanentRedirect(`/workspace/projects/${params.scenario}/assessment`);
  }

  const planData = await safeQuery("assessment plan", () =>
    Promise.all([
      listSites(organization.id),
      listApprovedTariffs(organization.id),
      loadSizingCatalog(organization.id),
      loadKplcCatalog(),
      db().select().from(uploadedAssets)
        .where(eq(uploadedAssets.organizationId, organization.id))
        .orderBy(desc(uploadedAssets.createdAt))
        .limit(10),
    ]),
  );
  if (!planData.ok) return <DegradedNotice />;
  const [allSites, approvedTariffs, catalog, tariffCatalog, orgAssets] = planData.data;
  const energySites = allSites.filter(hasEnergySystems);
  const initialSiteId = energySites.find(site => site.id === params.site)?.id ?? energySites[0]?.id;


  if (energySites.length === 0) {
    return (
      <main>
        <header className="ws-header">
          <LevelEyebrow level={3} />
          <h1>Add a project first.</h1>
        </header>
        <section className="ws-card system-gate-card">
          <h2>Enable solar, grid or EV charging to start an assessment.</h2>
          <p className="ws-muted">
            Add a project with at least one energy system. StimaPulse will
            then guide you through the information needed for a recommendation.
          </p>
          <Link href="/workspace/projects?new=1" className="primary-button">
            Create a project
          </Link>
        </section>
      </main>
    );
  }

  const initialSite = energySites.find((site) => site.id === initialSiteId);

  return (
    <main>
      {initialSite && params.site && (
        <nav className="workspace-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            {initialSite.customerId && initialSite.customerName ? (
              <>
                <li><Link href="/workspace/customers">Customers</Link></li>
                <li><Link href={`/workspace/customers/${initialSite.customerId}`}>{initialSite.customerName}</Link></li>
              </>
            ) : (
              <li><Link href="/workspace/projects">Projects</Link></li>
            )}
            <li>{initialSite.name}</li>
            <li aria-current="page">Assessment</li>
          </ol>
        </nav>
      )}
      <header className="ws-header">
        <LevelEyebrow level={3} />
        <h1>Tell us about the project.</h1>
        <p className="ws-muted">
          Calculated hour by hour for your site. Saved and versioned. This is what proposals and reports use.
        </p>
        <LevelStepBack />
      </header>
      <PlanStepper
        key={`${context.authUserId}:${organization.id}:${initialSiteId}`}
        sites={energySites.map((site) => ({
          id: site.id,
          name: site.customerName ? `${site.name}, for ${site.customerName}` : site.name,
          countryCode: site.countryCode,
          systems: enabledSystemIds(site)
            .filter(isEnergySystem)
            .map((id) => systemById(id).shortLabel),
        }))}
        initialDraft={null}
        approvedTariffs={approvedTariffs}
        regionalTariffs={tariffCatalog.profiles}
        tariffUpdatedAt={tariffCatalog.updatedAt}
        surchargesEffectiveFrom={tariffCatalog.surchargesEffectiveFrom}
        tariffSourceUnavailable={tariffCatalog.source === "unavailable"}
        googleAvailable={solarProviderCapabilities().googleAvailable}
        eeaRestricted={solarProviderCapabilities().eeaRestricted}
        catalog={catalog}
        orgAssets={orgAssets}
        initialSiteId={initialSiteId}
      />
    </main>
  );
}
