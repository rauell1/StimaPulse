import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  boreholeAssets,
  pumpAssets,
  sites,
  testPumpingRecords,
  waterAssetDocuments,
  waterAssetEvents,
  waterManualReadings,
  waterTanks,
} from "@/db/schema";

export async function getWaterWorkspace(organizationId: string) {
  const siteRows = await db()
    .select({
      id: sites.id,
      name: sites.name,
      countryCode: sites.countryCode,
      enabled: sites.waterPumpingEnabled,
      sourceType: sites.waterSourceType,
    })
    .from(sites)
    .where(and(eq(sites.organizationId, organizationId), isNull(sites.deletedAt)))
    .orderBy(sites.name);

  const boreholes = await db()
    .select({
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
      safeDesignYieldM3H: boreholeAssets.safeDesignYieldM3H,
      maxPumpingHoursDay: boreholeAssets.maxPumpingHoursDay,
      demandM3Day: boreholeAssets.demandM3Day,
    })
    .from(boreholeAssets)
    .innerJoin(sites, eq(boreholeAssets.siteId, sites.id))
    .where(
      and(
        eq(boreholeAssets.organizationId, organizationId),
        eq(sites.organizationId, organizationId),
        isNull(boreholeAssets.deletedAt),
        isNull(sites.deletedAt),
      ),
    )
    .orderBy(desc(boreholeAssets.createdAt));

  const tests =
    boreholes.length === 0
      ? []
      : await db()
          .select()
          .from(testPumpingRecords)
          .innerJoin(boreholeAssets, eq(testPumpingRecords.boreholeId, boreholeAssets.id))
          .where(and(eq(boreholeAssets.organizationId, organizationId), isNull(boreholeAssets.deletedAt)))
          .orderBy(desc(testPumpingRecords.testDate))
          .limit(100);

  return { sites: siteRows, boreholes, tests: tests.map((row) => row.test_pumping_records) };
}

export async function getBoreholeDetail(organizationId: string, boreholeId: string) {
  const rows = await db()
    .select({
      borehole: boreholeAssets,
      siteName: sites.name,
      siteEnabled: sites.waterPumpingEnabled,
    })
    .from(boreholeAssets)
    .innerJoin(sites, eq(boreholeAssets.siteId, sites.id))
    .where(
      and(
        eq(boreholeAssets.id, boreholeId),
        eq(boreholeAssets.organizationId, organizationId),
        isNull(boreholeAssets.deletedAt),
        isNull(sites.deletedAt),
      ),
    )
    .limit(1);

  if (!rows[0]) return null;
  const { borehole, siteName, siteEnabled } = rows[0];

  const [tests, pump, tanks, events, documents, readings] = await Promise.all([
    db()
      .select()
      .from(testPumpingRecords)
      .where(eq(testPumpingRecords.boreholeId, boreholeId))
      .orderBy(desc(testPumpingRecords.testDate)),

    db()
      .select()
      .from(pumpAssets)
      .where(eq(pumpAssets.boreholeId, boreholeId))
      .orderBy(desc(pumpAssets.installationDate))
      .limit(1),

    db()
      .select()
      .from(waterTanks)
      .where(and(eq(waterTanks.siteId, borehole.siteId), eq(waterTanks.organizationId, organizationId)))
      .orderBy(waterTanks.name),

    db()
      .select()
      .from(waterAssetEvents)
      .where(and(eq(waterAssetEvents.boreholeId, boreholeId), eq(waterAssetEvents.organizationId, organizationId)))
      .orderBy(desc(waterAssetEvents.eventDate))
      .limit(200),

    db()
      .select()
      .from(waterAssetDocuments)
      .where(and(eq(waterAssetDocuments.boreholeId, boreholeId), eq(waterAssetDocuments.organizationId, organizationId)))
      .orderBy(desc(waterAssetDocuments.createdAt))
      .limit(100),

    db()
      .select()
      .from(waterManualReadings)
      .where(and(eq(waterManualReadings.boreholeId, boreholeId), eq(waterManualReadings.organizationId, organizationId)))
      .orderBy(desc(waterManualReadings.readingDate))
      .limit(100),
  ]);

  return {
    borehole,
    siteName,
    siteEnabled,
    tests,
    pump: pump[0] ?? null,
    tanks,
    events,
    documents,
    readings,
  };
}
