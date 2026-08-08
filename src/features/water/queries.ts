import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { boreholeAssets, sites, testPumpingRecords } from "@/db/schema";

export async function getWaterWorkspace(organizationId: string) {
  const siteRows = await db().select({ id: sites.id, name: sites.name, countryCode: sites.countryCode, enabled: sites.waterPumpingEnabled, sourceType: sites.waterSourceType }).from(sites).where(and(eq(sites.organizationId, organizationId), isNull(sites.deletedAt))).orderBy(sites.name);
  const boreholes = await db().select({
    id: boreholeAssets.id,
    siteId: boreholeAssets.siteId,
    siteName: sites.name,
    assetCode: boreholeAssets.assetCode,
    name: boreholeAssets.name,
    status: boreholeAssets.status,
    intendedUse: boreholeAssets.intendedUse,
    countyRegion: boreholeAssets.countyRegion,
    drilledDepthM: boreholeAssets.drilledDepthM,
    effectiveDepthM: boreholeAssets.effectiveDepthM,
    expectedYieldM3H: boreholeAssets.expectedYieldM3H,
    testedYieldM3H: boreholeAssets.testedYieldM3H,
  }).from(boreholeAssets).innerJoin(sites, eq(boreholeAssets.siteId, sites.id)).where(and(eq(boreholeAssets.organizationId, organizationId), eq(sites.organizationId, organizationId), isNull(boreholeAssets.deletedAt), isNull(sites.deletedAt))).orderBy(desc(boreholeAssets.createdAt));
  const tests = boreholes.length === 0 ? [] : await db().select().from(testPumpingRecords).innerJoin(boreholeAssets, eq(testPumpingRecords.boreholeId, boreholeAssets.id)).where(and(eq(boreholeAssets.organizationId, organizationId), isNull(boreholeAssets.deletedAt))).orderBy(desc(testPumpingRecords.testDate)).limit(100);
  return { sites: siteRows, boreholes, tests: tests.map((row) => row.test_pumping_records) };
}
