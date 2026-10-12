import { auth } from "@/lib/auth";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { loadSizingCatalog } from "@/features/workspace/sizing-catalog-source";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) return Response.json({ error: "Sign in to read workspace equipment." }, { status: 401, headers });
  const region = new URL(request.url).searchParams.get("region") ?? "KE";
  if (!SUPPORTED_MARKETS.some(market => market.countryCode === region)) return Response.json({ error: "Select a supported market." }, { status: 400, headers });
  try {
    const context = await getWorkspaceContext();
    const organizationId = context?.organization?.id;
    if (!organizationId || context?.degraded) return Response.json({ error: "Workspace unavailable." }, { status: 503, headers });
    const actor = await resolveActor(session.user.id, organizationId);
    if (!actor || !can(actor, "equipment.read", { organizationId })) return Response.json({ error: "Workspace unavailable." }, { status: 403, headers });
    return Response.json({ catalog: await loadSizingCatalog(organizationId, region) }, { headers });
  } catch { return Response.json({ error: "Equipment specifications could not be loaded. Retry before calculating." }, { status: 503, headers }); }
}
