import { randomUUID } from "node:crypto";
import Link from "next/link";
import { getWaterWorkflowRecords } from "../workflow-queries";
import { waterTemplate } from "../workflow-catalog";
import { WaterWorkflowForm } from "./workflow-form";
import { safeQuery } from "@/features/workspace/safe-query";
import { DegradedNotice } from "@/features/workspace/components/degraded-notice";

export async function WaterWorkflowPanel({ organizationId, boreholeId, canWrite }: { organizationId: string; boreholeId: string; canWrite: boolean }) {
  const result = await safeQuery("water engineering records", () => getWaterWorkflowRecords(organizationId, boreholeId));
  if (!result.ok) return <DegradedNotice />;
  return <>
    {canWrite && <section className="ws-card"><h2>New engineering record</h2><WaterWorkflowForm boreholeId={boreholeId} requestId={randomUUID()} /></section>}
    <section className="ws-card"><h2>Saved reports and project records</h2>
      <p className="ws-muted">Showing the latest 100 records. Service updates share a job reference; earlier findings remain available.</p>
      {result.data.length === 0 ? <p>No engineering records yet.</p> : <div className="water-table-wrap"><table className="report-table">
        <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Record</th><th scope="col">Job / status</th></tr></thead>
        <tbody>{result.data.map(({ record }) => { const data = record.data as { jobReference?: string; status?: string }; return <tr key={record.id}>
          <td>{record.recordDate}</td><td>{waterTemplate(record.kind)?.label ?? record.kind}</td>
          <td><Link href={`/workspace/water/${boreholeId}/records/${record.id}`}>{record.title}</Link></td>
          <td>{record.kind === "service" ? `${data.jobReference ?? ""} / ${data.status ?? ""}` : ""}</td>
        </tr>; })}</tbody>
      </table></div>}
    </section>
  </>;
}
