import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { reserveUsage } from "./reservations";
import { serverEnv } from "@/lib/config/env";
import { runtimeConfig } from "@/lib/config/runtime";
export interface AiReservation {id:string;organizationId:string;inputPrice:number;outputPrice:number;maximum:number;resource?:"ai-microusd"|"ai-free-requests"|"unmetered"}
export function aiCost(inputTokens:number,outputTokens:number,inputPrice:number,outputPrice:number) {
  if(![inputTokens,outputTokens,inputPrice,outputPrice].every(n=>Number.isSafeInteger(n) && n>=0)) throw new Error('Invalid usage');
  const cost=Math.max(1,Math.ceil((inputTokens*inputPrice+outputTokens*outputPrice)/1_000_000));
  if(!Number.isSafeInteger(cost) || cost>1_000_000_000) throw new Error('Cost exceeds configured capacity');
  return cost;
}
/** Prices must bound every enabled model; interrupted/unknown calls retain their reservation. */
export async function reserveAiBudget(organizationId: string, maxInputBytes: number, maxOutputTokens: number):Promise<AiReservation> {
  const config=runtimeConfig();
  if (config.AI_BILLING_MODE === "unmetered") {
    return { id: crypto.randomUUID(), organizationId, inputPrice: 0, outputPrice: 0, maximum: 0, resource: "unmetered" };
  }
  if (config.AI_BILLING_MODE === "nvidia-free") {
    // Free mode is explicit and restricted to NVIDIA's hosted endpoint.
    const env = serverEnv();
    const base = new URL(env.NVIDIA_DOCUMENT_BASE_URL);
    if (base.origin !== "https://integrate.api.nvidia.com" || !["/v1", "/v1/"].includes(base.pathname) || base.username || base.password || base.search || base.hash) {
      throw new Error("Invalid runtime configuration: free AI requires NVIDIA hosted endpoints");
    }
    const id = crypto.randomUUID();
    await reserveUsage(organizationId, id, "ai-free-requests", 1, config.AI_DAILY_REQUEST_LIMIT);
    return { id, organizationId, inputPrice: 0, outputPrice: 0, maximum: 1, resource: "ai-free-requests" };
  }
  const inputPrice=config.AI_INPUT_MICROUSD_PER_MILLION_TOKENS;
  const outputPrice=config.AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS;
  const dailyBudget=config.AI_DAILY_BUDGET_MICROUSD;
  if(inputPrice === undefined || outputPrice === undefined || dailyBudget === undefined) throw new Error("AI budget pricing is not configured");
  // One UTF-8 byte per token conservatively bounds text; reserve extra system/tool framing.
  const maximum=aiCost(maxInputBytes+32_768,maxOutputTokens,inputPrice,outputPrice);
  const id=crypto.randomUUID();
  await reserveUsage(organizationId,id,'ai-microusd',maximum,dailyBudget);
  return {id,organizationId,inputPrice,outputPrice,maximum};
}
export async function settleAiBudget(reservation:AiReservation,usage:{inputTokens?:number;outputTokens?:number}) {
  if(reservation.resource === "ai-free-requests" || reservation.resource === "unmetered") return;
  if(usage.inputTokens===undefined || usage.outputTokens===undefined) return;
  const actual=aiCost(usage.inputTokens,usage.outputTokens,reservation.inputPrice,reservation.outputPrice);
  if(actual>reservation.maximum) throw new Error('Provider usage exceeded reserved cost; review pricing and framing bounds');
  await db().execute(sql`WITH prior AS (SELECT id,organization_id,resource,"window",units FROM usage_reservations
    WHERE id=${reservation.id}::uuid AND organization_id=${reservation.organizationId}::uuid AND resource='ai-microusd' FOR UPDATE),
    settled AS (UPDATE usage_reservations r SET units=${actual} FROM prior p WHERE r.id=p.id AND r.units>=${actual}
      RETURNING p.organization_id,p.resource,p."window",p.units-${actual} AS refund)
    UPDATE usage_counters c SET used=c.used-s.refund FROM settled s
    WHERE c.organization_id=s.organization_id AND c.resource=s.resource AND c."window"=s."window"`);
}
