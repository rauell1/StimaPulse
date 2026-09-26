"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { organizations } from "@/db/schema";

export async function updatePlanAction(formData: FormData) {
  const { data: session } = await auth.getSession();
  if (!session?.user || !isSuperAdmin(session.user.email)) return;

  const orgId = formData.get("orgId") as string;
  const planTier = formData.get("planTier") as string;
  const expiresAt = formData.get("expiresAt") as string | null;

  await db()
    .update(organizations)
    .set({
      planTier,
      planExpiresAt: expiresAt ? new Date(expiresAt) : null,
    })
    .where(eq(organizations.id, orgId));

  revalidatePath("/workspace/admin/organizations");
}

export async function suspendOrgAction(formData: FormData) {
  const { data: session } = await auth.getSession();
  if (!session?.user || !isSuperAdmin(session.user.email)) return;

  const orgId = formData.get("orgId") as string;

  await db()
    .update(organizations)
    .set({ deletedAt: new Date() })
    .where(eq(organizations.id, orgId));

  revalidatePath("/workspace/admin/organizations");
}

export async function reinstateOrgAction(formData: FormData) {
  const { data: session } = await auth.getSession();
  if (!session?.user || !isSuperAdmin(session.user.email)) return;

  const orgId = formData.get("orgId") as string;

  await db()
    .update(organizations)
    .set({ deletedAt: null })
    .where(eq(organizations.id, orgId));

  revalidatePath("/workspace/admin/organizations");
}
