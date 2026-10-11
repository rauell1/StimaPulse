import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { organizations } from "@/db/schema";

/** Use the same current issuing organization in the preview and both downloads. */
export async function getDocumentBrand(organizationId: string) {
  const [brand] = await db().select({ name: organizations.name, logoUrl: organizations.logoUrl, brandColor: organizations.brandColor, contactEmail: organizations.contactEmail, websiteUrl: organizations.websiteUrl, address: organizations.address })
    .from(organizations).where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt))).limit(1);
  return brand ?? null;
}
