import { z } from "zod";
import { auth } from "@/lib/auth";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { resolveActor } from "@/lib/authz/membership";
import { renderPaymentReceipt, paymentReceiptForUser } from "@/lib/billing/receipt";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { data } = await auth.getSession();
  if (!data?.user?.id || data.user.emailVerified !== true) return new Response("Unauthorized", {status:401});
  const context = await getWorkspaceContext(); const id = z.uuid().safeParse((await params).id);
  if (!id.success || !context?.organization || context.authUserId !== data.user.id) return new Response("Unavailable", {status:404});
  const actor = await resolveActor(data.user.id,context.organization.id);
  if (!actor || !["owner","admin"].includes(actor.role)) return new Response("Unavailable", {status:404});
  const p=await paymentReceiptForUser(data.user.id,actor.organizationId,id.data); if(!p) return new Response("Unavailable",{status:404});
  const bytes=await renderPaymentReceipt({id:String(p.id),organizationName:String(p.name),paymentReference:String(p.payment_reference),amountMinor:String(p.amount_minor),currency:String(p.currency),confirmedAt:String(p.confirmed_at),expiresAt:String(p.expires_at)});
  return new Response(Buffer.from(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":`attachment; filename="StimaPulse-receipt-${id.data}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
