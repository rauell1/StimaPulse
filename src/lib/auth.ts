import { db } from "@/db";
import { sql } from "drizzle-orm";
import { authSdk } from "@/lib/auth-sdk";

const sdkAuth = authSdk;

/**
 * Server-side Neon Auth integration for pages, route handlers and actions.
 * The SDK itself lives in "@/lib/auth-sdk" (the proxy uses it directly).
 */

/** Reject cached sessions as soon as a verified erasure request is persisted. */
export const auth=new Proxy(sdkAuth,{
  get(target,property,receiver) {
    if(property==="getSession") return async(...args:Parameters<typeof sdkAuth.getSession>)=>{
      const result=await target.getSession(...args);
      if(result?.data?.user) {
        const blocked=await db().execute(sql`SELECT 1 FROM erasure_requests WHERE auth_user_id=${result.data.user.id} LIMIT 1`);
        if(blocked.rows.length) return {...result,data:null};
      }
      return result;
    };
    return Reflect.get(target,property,receiver);
  }
});
