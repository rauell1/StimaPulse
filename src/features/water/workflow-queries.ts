import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { boreholeAssets, sites, waterWorkflowRecords } from "@/db/schema";

export async function getWaterWorkflowRecords(organizationId: string, boreholeId: string, recordId?: string) {
  return db().select({ record: waterWorkflowRecords, assetName: boreholeAssets.name, assetCode: boreholeAssets.assetCode, siteName: sites.name }).from(waterWorkflowRecords)
    .innerJoin(boreholeAssets, eq(boreholeAssets.id, waterWorkflowRecords.boreholeId))
    .innerJoin(sites, eq(sites.id, boreholeAssets.siteId))
    .where(and(eq(waterWorkflowRecords.organizationId, organizationId), eq(waterWorkflowRecords.boreholeId, boreholeId),
      eq(boreholeAssets.organizationId, organizationId), eq(sites.organizationId, organizationId),
      recordId ? eq(waterWorkflowRecords.id, recordId) : undefined,
      isNull(boreholeAssets.deletedAt), isNull(sites.deletedAt)))
    .orderBy(desc(waterWorkflowRecords.createdAt)).limit(100);
}
