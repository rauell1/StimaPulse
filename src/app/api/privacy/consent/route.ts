import { eq,desc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { consentReceipts } from "@/db/schema";
import { receiptSchema } from "@/features/privacy-consent/receipt";
import { readBoundedText } from "@/lib/security/request-body";
import { apiRateLimiter, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
export async function POST(request:Request) {
  if(request.headers.get('origin')!==new URL(request.url).origin) return Response.json({error:'Origin rejected'},{status:403});
  const {data:session}=await auth.getSession();
  if(!session?.user) return Response.json({error:'Unauthorized'},{status:401});
  const limit=await apiRateLimiter.check(`consent:${session.user.id}`);
  if(limit.available===false) return rateLimitUnavailableResponse();
  if(!limit.allowed) return tooManyRequestsResponse(limit);
  try {
    const receipt=receiptSchema.parse(JSON.parse(await readBoundedText(request,2048)));
    const rows=await db().insert(consentReceipts).values({...receipt,authUserId:session.user.id}).returning({id:consentReceipts.id});
    return Response.json({id:rows[0].id},{headers:{'Cache-Control':'private, no-store'}});
  } catch {return Response.json({error:'Consent receipt could not be saved'},{status:400});}
}

export async function GET(request: Request) {
  if(request && !request.headers.get('cookie')) return Response.json({error:'Unauthorized'},{status:401,headers:{'Cache-Control':'private, no-store'}});
  const {data:session}=await auth.getSession();
  if(!session?.user) return Response.json({error:'Unauthorized'},{status:401});
  try {
    const rows=await db().select({policyVersion:consentReceipts.policyVersion,categories:consentReceipts.categories,createdAt:consentReceipts.createdAt})
      .from(consentReceipts).where(eq(consentReceipts.authUserId,session.user.id)).orderBy(desc(consentReceipts.createdAt)).limit(1);
    return Response.json({receipt:rows[0]??null},{headers:{'Cache-Control':'private, no-store'}});
  } catch {return Response.json({error:'Receipt unavailable'},{status:503});}
}
