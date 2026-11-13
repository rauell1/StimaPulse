import { exportRunDocument } from "@/features/workspace/run-document-route";
export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function GET(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  return exportRunDocument(params, "docx", request);
}
