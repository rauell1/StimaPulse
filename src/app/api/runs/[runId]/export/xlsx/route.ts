import { exportRunSpreadsheet } from "@/features/workspace/run-spreadsheet-route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  return exportRunSpreadsheet(request, params, "xlsx");
}
