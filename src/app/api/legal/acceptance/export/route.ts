import { auth } from "@/lib/auth";
import { latestLegalReceipt } from "@/features/legal/service";
const privateHeaders = { "Cache-Control": "private, no-store" };
export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  try {
    const receipt = await latestLegalReceipt(session.user.id);
    if (!receipt) return Response.json({ error: "No recorded acceptance is available." }, { status: 404, headers: privateHeaders });
    return Response.json({ recordId: receipt.id, authUserId: session.user.id, recordedAt: receipt.createdAt, acceptance: receipt.metadata,
      description: "A copy of the server acceptance record, not a government certificate or notarized signature." },
      { headers: { ...privateHeaders, "Content-Disposition": 'attachment; filename="StimaPulse-legal-acceptance.json"' } });
  } catch { return Response.json({ error: "Acceptance export is unavailable. Try again later." }, { status: 503, headers: privateHeaders }); }
}
