import { loadKplcStatus } from "@/lib/tariffs/kplc-status-store";

export const dynamic = "force-dynamic";
/** Public read-only summary: no credentials, tenant data, raw HTML or mutation. */
export async function GET() {
  try {
    const report = await loadKplcStatus();
    return Response.json({ ...report, commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null },
      { status: report.healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ job: "kplc-tariff-sync", status: "unavailable", healthy: false,
      message: "Could not verify the tariff job. Check deployment configuration and database access." },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
