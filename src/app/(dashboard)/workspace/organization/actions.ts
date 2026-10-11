"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { normalizeOrganizationLogo, validateSavedLogo } from "@/features/brand/organization-logo";
import { resolveActor } from "@/lib/authz/membership";
import { getWorkspaceContext } from "@/features/workspace/queries";

export type BrandingState = { error?: string; success?: boolean };
const httpUrl = z.string().max(2048).url().refine(value => ["https:", "http:"].includes(new URL(value).protocol));
const brandingSchema = z.object({
  name: z.string().trim().min(1).max(200),
  logoUrl: z.union([z.literal(""), httpUrl]),
  brandColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  contactEmail: z.union([z.literal(""), z.email().max(254)]),
  websiteUrl: z.union([z.literal(""), httpUrl]),
  address: z.string().trim().max(2000),
});

export async function saveOrganizationBranding(_previous: BrandingState, formData: FormData): Promise<BrandingState> {
 try {
  const { data: session } = await auth.getSession();
  if (!session?.user) throw new Error("Unauthenticated");

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) throw new Error("No active organization");

  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || (actor.role !== "admin" && actor.role !== "owner")) {
    throw new Error("Unauthorized");
  }

  const parsed = brandingSchema.safeParse(Object.fromEntries(
    ["name", "logoUrl", "brandColor", "contactEmail", "websiteUrl", "address"].map(key => [key, String(formData.get(key) ?? "")])));
  if (!parsed.success) return { error: "Check your name, contact details and links, then try again." };
  const { name, brandColor, contactEmail, websiteUrl, address } = parsed.data;
  let logoUrl: string | null = parsed.data.logoUrl || null;
  const logoFile = formData.get("logoFile");
  if (formData.get("removeLogo") === "on") {
    logoUrl = null;
  } else if (logoFile instanceof File && logoFile.size > 0) {
    try { logoUrl = await normalizeOrganizationLogo(new Uint8Array(await logoFile.arrayBuffer()), logoFile.type); }
    catch (error) { return { error: error instanceof Error ? error.message : "Choose a different logo." }; }
  } else if (!logoUrl && formData.get("savedLogo")) {
    try { logoUrl = await validateSavedLogo(String(formData.get("savedLogo"))); }
    catch { return { error: "Choose your logo again." }; }
  }

  const updated = await db().update(organizations)
    .set({ name, logoUrl, brandColor, contactEmail: contactEmail || null, websiteUrl: websiteUrl || null, address: address || null })
    .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)))
    .returning({ id: organizations.id });
  if (!updated.length) return { error: "Your organization could not be updated." };
  revalidatePath("/workspace/organization");
  revalidatePath("/workspace", "layout");
  return { success: true };
 } catch { return { error: "Could not save changes. Check your access and try again." }; }
}
