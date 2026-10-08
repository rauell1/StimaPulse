"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { resolveActor } from "@/lib/authz/membership";
import { getWorkspaceContext } from "@/features/workspace/queries";

export async function saveOrganizationBranding(formData: FormData) {
  const { data: session } = await auth.getSession();
  if (!session?.user) throw new Error("Unauthenticated");

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) throw new Error("No active organization");

  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || (actor.role !== "admin" && actor.role !== "owner")) {
    throw new Error("Unauthorized");
  }

  const name = formData.get("name")?.toString() || "";
  const logoUrl = formData.get("logoUrl")?.toString() || null;
  const brandColor = formData.get("brandColor")?.toString() || null;
  const contactEmail = formData.get("contactEmail")?.toString() || null;
  const websiteUrl = formData.get("websiteUrl")?.toString() || null;
  const address = formData.get("address")?.toString() || null;

  if (name.trim() === "") throw new Error("Name is required");

  await db()
    .update(organizations)
    .set({ name, logoUrl, brandColor, contactEmail, websiteUrl, address })
    .where(eq(organizations.id, organizationId));

  revalidatePath("/workspace/organization");
}
