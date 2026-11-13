import { effectivePlan } from "@/lib/billing/plans";
import { notFound, redirect } from "next/navigation";
import { ProposalDocument } from "@/features/workspace/components/proposal-document";
import { PrintReportButton } from "@/features/workspace/components/print-report-button";
import { ProjectJourney } from "@/features/workspace/components/project-journey";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { getDocumentBrand } from "@/features/workspace/document-brand";
import { safeQuery } from "@/features/workspace/safe-query";
import {
  buildRunDocument,
  parseDocumentExportOptions,
  serializeDocumentExportQuery,
} from "@/lib/reports/run-document";
import { DocumentExportControls } from "@/features/workspace/components/document-export-controls";
import { DocumentToolbar } from "@/features/workspace/components/document-toolbar";
import { ShareProposalButton, ShareToWhatsAppButton } from "@/features/workspace/components/share-proposal";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { formatMoneyMinor } from "@/lib/format";
import { ProposalVideoPanel } from "@/features/workspace/components/proposal-video-panel";
import { proposalVideosEnabled } from "@/features/proposal-videos/service";
import { videoReadiness } from "@/features/proposal-videos/variables";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
export const metadata = { title: { absolute: "Client proposal" } };

export default async function ProposalPage({
  params,
  searchParams,
}: {
  params: Promise<{ scenarioId: string; runId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await getWorkspaceContext();
  const organization = context?.organization;
  if (!context || !organization) redirect("/auth/sign-in");
  const [{ scenarioId, runId }, resolvedSearch] = await Promise.all([params, searchParams]);
  const options = parseDocumentExportOptions(resolvedSearch);
  const querySuffix = serializeDocumentExportQuery(options);
  const query = await safeQuery("client proposal", async () => ({ run: await getRunRecord(organization.id, runId), brand: await getDocumentBrand(organization.id) }));
  if (!query.ok) return <DegradedNotice />;
  const { run, brand } = query.data;
  if (!run || !brand || run.scenarioId !== scenarioId || run.status !== "succeeded" || !run.outputs) notFound();
  const model = buildRunDocument(run, brand, options);
  const { inputs, outputs } = run;
  const market = SUPPORTED_MARKETS.find((item) => item.currency === inputs.site.currency);
  const money = (minor: number) => formatMoneyMinor(minor, inputs.site.currency, market?.minorUnitExponent ?? 2, market?.countryCode);
  const hasPrice = outputs.financial.baselineCostDayMinor !== 0;
  const payback = outputs.financial.simplePaybackYears;
  const firstYear = model.highlights?.find((item) => item.label === "First-year saving")?.value ?? money(outputs.financial.savingsYear1Minor);
  const hero = {
    figures: [
      { label: "Upfront cost", value: money(inputs.financial.capexMinor) },
      { label: "First-year saving", value: hasPrice ? firstYear : "Add electricity prices" },
      { label: "Time to recover the cost", value: !hasPrice ? "Add electricity prices" : payback === null ? `More than ${inputs.financial.analysisYears} years` : `${payback.toFixed(1)} years` },
    ],
    chips: [
      inputs.pv.dcKwp > 0 ? `${inputs.pv.dcKwp.toFixed(1)} kW of solar` : "No solar panels",
      inputs.battery.usableKwh > 0 ? `${inputs.battery.usableKwh.toFixed(1)} kWh battery` : "No battery",
      ...(inputs.inverter.acKw > 0 ? [`${inputs.inverter.acKw.toFixed(1)} kW inverter`] : []),
    ],
  };
  const free = effectivePlan(organization) === "free";
  const readiness = videoReadiness(run);
  return <main className="report proposal-report">
    <DocumentToolbar
      primary={free
        ? <ShareProposalButton title={model.title} />
        : { label: "Request supplier quotes", href: `/workspace/decisions?section=procurement&scenario=${scenarioId}` }}
      secondary={
        <ShareToWhatsAppButton
          title={model.title}
          figures={hero.figures}
          chips={hero.chips}
        />
      }
      items={[
        ...(free
          ? [
              { label: "Word document", href: "/workspace/subscription", pro: true },
              { label: "PDF document", href: "/workspace/subscription", pro: true },
              { label: "Request supplier quotes", href: `/workspace/decisions?section=procurement&scenario=${scenarioId}`, pro: true },
            ]
          : [
              { label: "Download Word", href: `/api/runs/${run.id}/export/docx${querySuffix}`, download: true },
              { label: "Download PDF", href: `/api/runs/${run.id}/export/pdf${querySuffix}`, download: true },
            ]),
        { label: "Your system report", href: `/workspace/projects/${scenarioId}/report/${run.id}` },
        { label: "Ask StimaPulse AI about this proposal", href: `?ai=true&run=${run.id}`, scroll: false },
        { label: "Back to the project", href: `/workspace/projects/${scenarioId}` },
      ]}
      extra={<PrintReportButton />}
    />
    <DocumentExportControls runId={run.id} initialOptions={options} syncUrl />
    <div className="no-print"><ProjectJourney scenarioId={scenarioId} projectName={run.scenarioName} siteName={run.siteName} stage="proposal" proposalRunId={run.id} /></div>
    {proposalVideosEnabled() ? <ProposalVideoPanel runId={run.id} free={free} blockedReason={readiness.ready ? null : readiness.reason} /> : null}
    <ProposalDocument model={model} hero={hero} figureSrc={(id) => `/api/runs/${run.id}/figures/${encodeURIComponent(id)}?c=${model.color}`} />
  </main>;
}
