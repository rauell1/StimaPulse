"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function impersonateOrgAction(orgId: string) {
  const { data: session } = await auth.getSession();
  if (!session?.user || !isSuperAdmin(session.user.email)) {
    throw new Error("Unauthorized");
  }

  // Verify org exists
  const org = await db().select({ id: organizations.id, name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .limit(1);

  if (!org[0]) throw new Error("Organization not found");

  const jar = await cookies();
  // Set the workspace org cookie to the target org
  jar.set("StimaPulse-org", orgId, { path: "/", httpOnly: true, sameSite: "lax" });
  // Set an impersonation marker so we can show the banner and allow exit
  jar.set("StimaPulse-admin-impersonating", JSON.stringify({ orgId, orgName: org[0].name }), {
    path: "/", httpOnly: true, sameSite: "lax",
  });

  redirect("/workspace");
}

export async function exitImpersonationAction() {
  const { data: session } = await auth.getSession();
  if (!session?.user || !isSuperAdmin(session.user.email)) {
    throw new Error("Unauthorized");
  }

  const jar = await cookies();
  jar.delete("StimaPulse-admin-impersonating");
  // Reset org cookie so it goes back to their own org
  jar.delete("StimaPulse-org");

  redirect("/workspace");
}
