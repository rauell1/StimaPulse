import "server-only";
import { db } from "@/db";
import { platformAuditEvents } from "@/db/schema";
/** Record an authorized attempt before side effects; never include message/document content or credentials. */
export async function recordPlatformAction(authUserId: string, action: string, metadata: Record<string, string | number | boolean> = {}) {
  await db().insert(platformAuditEvents).values({ authUserId, action, metadata });
}
