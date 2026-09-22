import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getWaterWorkflowRecords } from "@/features/water/workflow-queries";
import { WaterWorkflowRecord } from "@/features/water/components/workflow-record";
import { WaterRecordExport } from "@/features/water/components/workflow-export";
import { type RecordData } from "@/features/water/workflow-engine";
import { waterRecordCsv } from "@/features/water/workflow-export";

export const dynamic = "force-dynamic";
export const metadata = { title: "Water engineering report", robots: { index: false } };

export default async function WaterReportPage({ params }: { params: Promise<{ boreholeId: string; recordId: string }> }) {
  const { boreholeId, recordId } = await params;
  if (!z.string().uuid().safeParse(boreholeId).success || !z.string().uuid().safeParse(recordId).success) notFound();
  const context = await getWorkspaceContext();
  if (!context?.organization) redirect("/auth/sign-in");
  const rows = await getWaterWorkflowRecords(context.organization.id, boreholeId, recordId);
  if (!rows[0]) notFound();
  const record = rows[0].record;
  return <main><p><Link href={`/workspace/water/${boreholeId}?tab=records`}>Back to engineering records</Link></p>
    <WaterRecordExport id={record.id} csv={waterRecordCsv(record.kind, record.data as RecordData)} />
    <WaterWorkflowRecord record={record} assetLabel={`${rows[0].siteName} / ${rows[0].assetCode} / ${rows[0].assetName}`} />
  </main>;
}
