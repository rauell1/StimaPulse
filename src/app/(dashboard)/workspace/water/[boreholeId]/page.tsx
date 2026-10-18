import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { getBoreholeDetail } from "@/features/water/queries";
import { BoreholeOverviewTab, BoreholePumpTab } from "@/features/water/components/borehole-asset-tabs";
import { BoreholeDocumentsTab, BoreholeTimelineTab } from "@/features/water/components/borehole-record-tabs";
import { BoreholeMonitoringTab, BoreholeTestsTab } from "@/features/water/components/borehole-test-tabs";
import { boreholeView, fmt } from "@/features/water/components/borehole-ui";
import { BoreholeDemandTab, BoreholeStorageTab } from "@/features/water/components/borehole-water-tabs";
import { WaterWorkflowPanel } from "@/features/water/components/workflow-panel";

export const dynamic = "force-dynamic";

type Params = Promise<{ boreholeId: string }>;
type SearchParams = Promise<{ tab?: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  await params;
  return { title: "Borehole" };
}

const TABS = [
  { key: "records", label: "Engineering records" },
  { key: "overview", label: "Overview" },
  { key: "pump", label: "Pump system" },
  { key: "demand", label: "Water demand" },
  { key: "storage", label: "Storage & scenarios" },
  { key: "tests", label: "Test pumping" },
  { key: "monitoring", label: "Monitoring" },
  { key: "timeline", label: "Timeline" },
  { key: "documents", label: "Documents" },
] as const;

type Tab = (typeof TABS)[number]["key"];

export default async function BoreholePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { boreholeId } = await params;
  const { tab: rawTab } = await searchParams;
  const tab: Tab = (TABS.map((t) => t.key).includes(rawTab as Tab) ? rawTab : "overview") as Tab;

  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!organization) redirect("/auth/sign-in");

  const result = await safeQuery("borehole detail", () => getBoreholeDetail(organization.id, boreholeId));
  if (!result.ok) return <main><DegradedNotice /></main>;
  if (!result.data) notFound();

  const canWrite = organization.role !== "viewer";
  const view = boreholeView(result.data, boreholeId, canWrite);
  const { borehole, siteName, safeYield, dailySafeProduction, demandCoverageOk } = view;

  const base = `/workspace/water/${boreholeId}`;
  const tabUrl = (key: string) => `${base}?tab=${key}`;

  return (
    <main>
      <header className="ws-header water-header">
        <div>
          <p className="eyebrow">
            <Link href="/workspace/water">← Water & Pumping</Link>
            <span className="eyebrow-sep" aria-hidden="true">·</span>
            {siteName}
          </p>
          <h1>{borehole.name}</h1>
          <p className="ws-muted">{borehole.assetCode}{borehole.countyRegion ? ` · ${borehole.countyRegion}` : ""}</p>
        </div>
        <span className={`ws-badge ws-badge-${borehole.status}`}>{borehole.status}</span>
      </header>

      {/* Quick KPI strip */}
      <div className="borehole-kpi-strip">
        <div className="borehole-kpi">
          <span>Drilled depth</span>
          <strong>{fmt(borehole.drilledDepthM, "m", 0)}</strong>
        </div>
        <div className="borehole-kpi">
          <span>Tested yield</span>
          <strong>{fmt(borehole.testedYieldM3H, "m³/h")}</strong>
        </div>
        <div className="borehole-kpi">
          <span>Safe design yield</span>
          <strong>{fmt(safeYield, "m³/h")}</strong>
        </div>
        <div className="borehole-kpi">
          <span>Daily safe production</span>
          <strong>{dailySafeProduction != null ? `${dailySafeProduction.toFixed(1)} m³/day` : "-"}</strong>
        </div>
        <div className="borehole-kpi">
          <span>Daily demand</span>
          <strong>{fmt(borehole.demandM3Day, "m³/day", 1)}</strong>
        </div>
        <div className={`borehole-kpi${demandCoverageOk === false ? " borehole-kpi-warn" : demandCoverageOk === true ? " borehole-kpi-ok" : ""}`}>
          <span>Capacity margin</span>
          <strong>
            {dailySafeProduction != null && borehole.demandM3Day != null
              ? `${(dailySafeProduction - borehole.demandM3Day).toFixed(1)} m³/day`
              : "-"}
          </strong>
        </div>
      </div>

      {/* Tab navigation */}
      <nav className="borehole-tabs" aria-label="Borehole sections">
        {TABS.map(({ key, label }) => (
          <Link key={key} href={tabUrl(key)} aria-current={tab === key ? "page" : undefined} className={tab === key ? "active" : undefined}>
            {label}
          </Link>
        ))}
      </nav>

      {tab === "records" && <WaterWorkflowPanel organizationId={organization.id} boreholeId={boreholeId} canWrite={canWrite} />}

      {tab === "overview" && <BoreholeOverviewTab view={view} />}

      {tab === "pump" && <BoreholePumpTab view={view} />}

      {tab === "demand" && <BoreholeDemandTab view={view} />}

      {tab === "storage" && <BoreholeStorageTab view={view} />}

      {tab === "tests" && <BoreholeTestsTab view={view} />}

      {tab === "monitoring" && <BoreholeMonitoringTab view={view} />}

      {tab === "timeline" && <BoreholeTimelineTab view={view} />}

      {tab === "documents" && <BoreholeDocumentsTab view={view} />}
    </main>
  );
}
