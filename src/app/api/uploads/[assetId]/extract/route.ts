import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema/operations";
import { organizationMembers } from "@/db/schema/tenancy";
import { eq, and } from "drizzle-orm";
import { logger } from "@/lib/observability/logger";
import { generateObject } from "ai";
import { z } from "zod";
import { resolveHeavyModel } from "@/lib/ai/nvidia";

import { PDFParse } from "pdf-parse";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ assetId: string }> }
): Promise<NextResponse> {
  const { assetId } = await params;

  // Authenticate user
  let authUserId: string;
  try {
    const session = await auth.getSession();
    if (!session?.data?.user) return new NextResponse("Unauthorized", { status: 401 });
    authUserId = session.data.user.id;
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // Look up asset and verify permissions
  const asset = await db()
    .select()
    .from(uploadedAssets)
    .where(eq(uploadedAssets.id, assetId))
    .limit(1)
    .then(res => res[0]);

  if (!asset || asset.deletedAt) return new NextResponse("Not Found", { status: 404 });
  if (asset.contentType !== "application/pdf") return new NextResponse("Only PDFs can be extracted", { status: 400 });

  // verify org membership
  const membership = await db()
    .select()
    .from(organizationMembers)
    .where(and(eq(organizationMembers.organizationId, asset.organizationId), eq(organizationMembers.authUserId, authUserId)))
    .limit(1)
    .then(res => res[0]);
  if (!membership) return new NextResponse("Forbidden", { status: 403 });

  try {
    const fileUrl = asset.objectKey.startsWith("http") 
      ? asset.objectKey 
      : `https://${process.env.BLOB_STORE_ID}.public.blob.vercel-storage.com/${asset.objectKey}`;
      
    const response = await fetch(fileUrl);
    if (!response.ok) return new NextResponse("Upstream storage error", { status: 502 });
    
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    // Parse PDF using v2 API
    const parser = new PDFParse({ data: buffer });
    const parsedPdf = await parser.getText();
    const textContent = parsedPdf.text;

    // Use AI to extract
    const model = resolveHeavyModel();
    const { object } = await generateObject({
      model,
      schema: z.object({
        siteName: z.string().optional().describe("The name of the site or project"),
        countryCode: z.string().length(2).optional().describe("The two letter ISO country code (e.g., KE, UG, US)"),
        energyDemandKwhPerDay: z.number().optional().describe("The daily energy demand or load in kWh/day"),
        utilityTariffRate: z.number().optional().describe("The cost of grid electricity per kWh in local currency"),
        currency: z.string().length(3).optional().describe("The 3-letter currency code (e.g., KES, USD)"),
        solarTargetCapacityKw: z.number().optional().describe("The requested or target solar PV capacity in kWp"),
        batteryTargetCapacityKwh: z.number().optional().describe("The requested or target battery storage capacity in kWh"),
        evChargerCount: z.number().optional().describe("The number of requested EV chargers or charging points"),
        evChargerPowerKw: z.number().optional().describe("The required charging capacity or power rating per EV charger in kW"),
      }),
      prompt: `Extract the following technical details from this RFQ document. If a detail is missing, leave it undefined. Do not guess.\n\nDocument text:\n${textContent.slice(0, 20000)}`,
    });

    return NextResponse.json(object);
  } catch (error) {
    logger.error("asset extraction failed", { assetId, error: String(error) });
    return new NextResponse("Extraction failed: " + String(error), { status: 500 });
  }
}
