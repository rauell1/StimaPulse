"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { assertPrivileged, recordPrivilegedDenial } from "@/lib/privileged-access";

export async function impersonateOrgAction(orgId: string) {
  const { data } = await auth.getSession();
  await assertPrivileged(data, "admin.impersonation");
  // Refusals by an authorized admin are audited too.
  await recordPrivilegedDenial(data, "admin.impersonation", "failed");
  void orgId;
  throw new Error("Impersonation is unavailable until scoped access and audit controls are implemented.");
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
