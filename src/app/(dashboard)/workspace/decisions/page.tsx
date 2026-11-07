import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getScenario } from "@/features/workspace/scenario-queries";
import { effectivePlan } from "@/lib/billing/plans";
import { getDecisionPlatformSummary, listAuditHistory } from "@/features/decision-platform/queries";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { FinanceSection, FleetSection, MarketDataSection, OperationsSection, OptimizeSection, ProcurementSection } from "@/features/decision-platform/components/decision-sections";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quotes and costs" };

export default async function DecisionsPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string; section?: string }>;
}) {
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");

  let fetchError = false;
  let summary: Awaited<ReturnType<typeof getDecisionPlatformSummary>> | null = null;
  let marketHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let fleetHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let financeHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let rfqHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let telemetryHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};
  let studyHistory: Awaited<ReturnType<typeof listAuditHistory>> = {};

  try {
    summary = await getDecisionPlatformSummary(context.organization.id);
    [marketHistory, fleetHistory, financeHistory, rfqHistory, telemetryHistory, studyHistory] = await Promise.all([
      listAuditHistory(context.organization.id, "market_data_record", summary.recentMarketData.map((record) => record.id)),
      listAuditHistory(context.organization.id, "fleet_asset", summary.recentFleetAssets.map((asset) => asset.id)),
      listAuditHistory(context.organization.id, "finance_case", summary.recentFinanceCases.map((item) => item.id)),
      listAuditHistory(context.organization.id, "procurement_rfq", summary.recentRfqs.map((rfq) => rfq.id)),
      listAuditHistory(context.organization.id, "telemetry_connection", summary.recentTelemetryConnections.map((connection) => connection.id)),
      listAuditHistory(context.organization.id, "optimization_study", summary.recentStudies.map((study) => study.id)),
    ]);
  } catch {
    fetchError = true;
  }

  if (fetchError || !summary) return <DegradedNotice />;

  const hasSites = summary.siteOptions.length > 0;
  const hasScenarios = summary.scenarioOptions.length > 0;
  const params = await searchParams;
  const requestedScenarioId = params.scenario;
  // The two jobs most people come for, then the less used tools, as a
  // Prosili style sub-menu beside one task at a time.
  const mainSections = [
    { id: "procurement", label: "Supplier quotes", hint: "Ask suppliers to price this design" },
    { id: "finance", label: "Project costs", hint: "Check the costs and financing" },
  ];
  const moreSections = [
    { id: "optimize", label: "Compare system sizes", hint: "" },
    { id: "operations", label: "Equipment monitoring", hint: "" },
    { id: "fleet", label: "Vehicles and chargers", hint: "" },
    { id: "market-data", label: "Prices and sources", hint: "" },
  ];
  const sections = [...mainSections, ...moreSections];
  const activeSection = sections.some(section => section.id === params.section) ? params.section : "procurement";
  // These tasks are Pro features (see PREMIUM_ACTIONS in lib/authz/policy.ts).
  // On Free, show why and how to upgrade instead of a form that would be refused.
  const proSections = new Set(["procurement", "finance", "operations", "optimize", "fleet"]);
  const isFree = effectivePlan(context.organization) === "free";
  const proLocked = isFree && proSections.has(activeSection ?? "");
  const proHeadings: Record<string, string> = {
    procurement: "Supplier quotes are part of Pro.",
    finance: "Project cost checks are part of Pro.",
    operations: "Equipment monitoring is part of Pro.",
    optimize: "Comparing system sizes is part of Pro.",
    fleet: "Vehicles and chargers are part of Pro.",
  };
  const sectionHref = (section: string) => `/workspace/decisions?section=${section}${requestedScenarioId ? `&scenario=${encodeURIComponent(requestedScenarioId)}` : ""}`;
  const selectedScenario = summary.scenarioOptions.find((item) => item.id === requestedScenarioId);
  const selectedScenarioId = selectedScenario?.id;

  // Quotes and costs belong to one option. Without a valid option, ask which
  // one instead of showing forms that are not tied to anything.
  if (!selectedScenario) {
    return (
      <main>
        <header className="ws-header">
          <p className="eyebrow"><span /> Quotes and costs</p>
          <h1>Choose the option you want quotes or costs for</h1>
          <p className="ws-muted">Supplier quotes and cost checks are made for one option of a project.</p>
        </header>
        {hasScenarios ? (
          <ul className="settings-records" aria-label="Your options">
            {summary.scenarioOptions.map((option) => {
              const distinctSite =
                option.siteName &&
                option.siteName.trim().toLowerCase() !== option.name.trim().toLowerCase()
                  ? option.siteName
                  : null;
              return (
                <li key={option.id}>
                  <div className="settings-record-row">
                    <div>
                      <Link href={`/workspace/decisions?section=${activeSection}&scenario=${encodeURIComponent(option.id)}`}>
                        <strong>{option.name}</strong>
                      </Link>
                      {distinctSite ? <span className="ws-muted"> · {distinctSite}</span> : null}
                    </div>
                    <Link
                      className="secondary-button"
                      href={`/workspace/decisions?section=${activeSection}&scenario=${encodeURIComponent(option.id)}`}
                    >
                      Open quotes &amp; costs
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <section className="ws-card">
            <h2>You have no designs yet.</h2>
            <p className="ws-muted">Design a system and save it as a project first. You can then ask suppliers to quote for it.</p>
            <p><Link className="primary-button" href="/workspace/studio">Start a new design</Link></p>
          </section>
        )}
      </main>
    );
  }

  // The journey links "4. Proposal" to the option's latest calculated
  // proposal, the same run the project pages use.
  let proposalRunId: string | null = null;
  try {
    const detail = await getScenario(context.organization.id, selectedScenario.id);
    proposalRunId = detail?.latestRun?.outputs ? detail.latestRun.id : null;
  } catch {
    proposalRunId = null;
  }

  const taskLink = (section: { id: string; label: string; hint: string }) => (
    <Link key={section.id} href={sectionHref(section.id)} aria-current={activeSection === section.id ? "page" : undefined}>
      <span>{section.label}{isFree && proSections.has(section.id) ? <span className="pro-badge">Pro</span> : null}</span>
      {section.hint && <small>{section.hint}</small>}
    </Link>
  );

  return (
    <main className="delivery-page">
      <ProjectJourney scenarioId={selectedScenario.id} projectName={selectedScenario.name} siteName={selectedScenario.siteName} stage="delivery" proposalRunId={proposalRunId} />

      <header className="project-head">
        <div>
          <p className="eyebrow">Quotes and costs</p>
          <h1>{selectedScenario.name}</h1>
          <p className="ws-muted">
            Ask suppliers to quote for this design and check what it costs.
          </p>
        </div>
        {summary.scenarioOptions.length > 1 && (
          <div className="scenario-toolbar project-header-actions">
            <details className="doc-more">
              <summary className="secondary-button">
                Switch option
              </summary>
              <ul className="doc-more-menu">
                {summary.scenarioOptions.map((option) => {
                  const distinctSite =
                    option.siteName &&
                    option.siteName.trim().toLowerCase() !== option.name.trim().toLowerCase()
                      ? option.siteName
                      : null;
                  return (
                    <li key={option.id}>
                      <Link
                        href={`/workspace/decisions?section=${activeSection}&scenario=${encodeURIComponent(option.id)}`}
                        aria-current={option.id === selectedScenario.id ? "page" : undefined}
                      >
                        {option.name}{distinctSite ? ` · ${distinctSite}` : ""}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </details>
          </div>
        )}
      </header>

      {context.organization.role !== "viewer" ? <div className="delivery-layout">
          <nav className="delivery-toc" aria-label="Project tasks">
            {mainSections.map(taskLink)}
            <p className="delivery-toc-label">More tools</p>
            {moreSections.map(taskLink)}
          </nav>
          <div className="settings-grid simple-task-grid">
        {proLocked ? (
        <section className="settings-card">
          <p className="eyebrow">Pro</p><h2>{proHeadings[activeSection ?? ""] ?? "This is part of Pro."}</h2>
          <p className="ws-muted">On the Free plan you can plan projects, compare options and share web reports. Pro adds supplier quotes, cost checks, system size comparison and monitoring for your whole organization.</p>
          <p><Link className="primary-button" href="/workspace/subscription">See Pro and request it</Link></p>
        </section>
        ) : <>

        {activeSection === "market-data" && <MarketDataSection summary={summary} history={marketHistory} />}

        {activeSection === "optimize" && <OptimizeSection summary={summary} history={studyHistory} selectedScenarioId={selectedScenarioId} hasScenarios={hasScenarios} />}

        {activeSection === "fleet" && <FleetSection summary={summary} history={fleetHistory} hasSites={hasSites} />}

        {activeSection === "finance" && <FinanceSection summary={summary} history={financeHistory} selectedScenarioId={selectedScenarioId} hasScenarios={hasScenarios} />}

        {activeSection === "procurement" && <ProcurementSection summary={summary} history={rfqHistory} selectedScenarioId={selectedScenarioId} hasScenarios={hasScenarios} />}

        {activeSection === "operations" && <OperationsSection summary={summary} history={telemetryHistory} hasSites={hasSites} />}
        </>}
        </div>
      </div> : (
        <section className="ws-card">
          <h2>You can view project records.</h2>
          <p className="ws-muted">Ask your project administrator to update costs, quotes, or equipment connections.</p>
        </section>
      )}
    </main>
  );
}
