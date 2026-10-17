import { effectivePlan } from "@/lib/billing/plans";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ProposalDocument } from "@/features/workspace/components/proposal-document";
import { PrintReportButton } from "@/features/workspace/components/print-report-button";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { getDocumentBrand } from "@/features/workspace/document-brand";
import { safeQuery } from "@/features/workspace/safe-query";
import { buildRunDocument } from "@/lib/reports/run-document";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
export const metadata = { title: { absolute: "Client proposal" } };

export default async function ProposalPage({ params }: { params: Promise<{ scenarioId: string; runId: string }> }) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");
  const { scenarioId, runId } = await params;
  const query = await safeQuery("client proposal", async () => ({ run: await getRunRecord(organization.id, runId), brand: await getDocumentBrand(organization.id) }));
  if (!query.ok) return <DegradedNotice />;
  const { run, brand } = query.data;
  if (!run || !brand || run.scenarioId !== scenarioId || run.status !== "succeeded" || !run.outputs) notFound();
  const model = buildRunDocument(run, brand);
  return <main className="report proposal-report">
    <div className="report-toolbar no-print">
      <Link className="text-link" href={`/workspace/projects/${scenarioId}`}>Back to project</Link>
      {effectivePlan(organization) !== "free" ? <>
      <a className="primary-button" href={`/api/runs/${run.id}/export/docx`}>Download Word</a>
      <a className="oauth-button" href={`/api/runs/${run.id}/export/pdf`}>Download PDF</a>
      </> : <Link className="oauth-button" href="/workspace/subscription">Upgrade for Word and PDF proposals</Link>}
      <PrintReportButton />
      <Link className="oauth-button" href={`/workspace/decisions?section=procurement&scenario=${scenarioId}`}>Request supplier quotes</Link>
      <Link className="oauth-button" href={`/workspace/projects/${scenarioId}/report/${run.id}`}>Full engineering report</Link>
      <Link className="oauth-button" href={`?ai=true&run=${run.id}`} scroll={false}>Ask about this proposal</Link>
    </div>
    <div className="no-print"><ProjectJourney scenarioId={scenarioId} projectName={run.scenarioName} siteName={run.siteName} stage="proposal" proposalRunId={run.id} /></div>
    <ProposalDocument model={model} />
  </main>;
}
