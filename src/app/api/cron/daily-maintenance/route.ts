import { createHash, timingSafeEqual } from "node:crypto";
import { expiredRfqWrite } from "@/features/suppliers/persistence";
import { del } from "@/lib/storage/blob-compat";
import { NextResponse } from "next/server";
import { and, eq, gt, inArray, isNotNull, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  auditEvents,
  mpesaAuthTokens,
  scenarios,
  supplierInvitations,
  uploadedAssets,
} from "@/db/schema";
import { cacheSet } from "@/lib/cache/redis";
import { logger } from "@/lib/observability/logger";
import { fetchSolarResource } from "@/lib/solar/nasa-power";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";
import { recordHeartbeat } from "@/lib/operations/heartbeat-store";
import { MAINTENANCE_COMPONENT } from "@/lib/operations/heartbeat";
import { runtimeConfig } from "@/lib/config/runtime";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Strategic East African project hubs for solar climatology cache warming
const REGIONAL_SOLAR_HUBS = [
  { name: "Nairobi", country: "Kenya", lat: -1.2864, lng: 36.8172 },
  { name: "Mombasa", country: "Kenya", lat: -4.0435, lng: 39.6682 },
  { name: "Kisumu", country: "Kenya", lat: -0.0917, lng: 34.768 },
  { name: "Lodwar", country: "Kenya", lat: 3.1191, lng: 35.5973 },
  { name: "Garissa", country: "Kenya", lat: -0.4532, lng: 39.646 },
  { name: "Kampala", country: "Uganda", lat: 0.3476, lng: 32.5825 },
  { name: "Arusha", country: "Tanzania", lat: -3.3869, lng: 36.683 },
] as const;

interface MaintenanceTaskResult {
  status: "ok" | "skipped" | "error";
  [key: string]: unknown;
}

async function handleMaintenance(req: Request) {
  const startedAt = Date.now();
  const authHeader = req.headers.get("authorization");
  const cronSecret = runtimeConfig().CRON_SECRET;

  if (!cronSecret) {
    logger.error("daily-maintenance invoked but CRON_SECRET is not configured on server");
    return NextResponse.json(
      { error: "CRON_SECRET is not configured on this server" },
      { status: 500 },
    );
  }

  const digest = (value: string) => createHash("sha256").update(value).digest();
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const authorized = Boolean(token) && timingSafeEqual(digest(token), digest(cronSecret));

  if (!authorized) {
    logger.warn("unauthorized daily-maintenance trigger attempt", {
      hasAuthHeader: Boolean(authHeader),
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const tasks: Record<string, MaintenanceTaskResult> = {};

  // Task 1: Foreign Exchange (FX) Rate Sync (KES, UGX, TZS, RWF vs USD/EUR)
  try {
    const liveRes=await fetch("https://open.er-api.com/v6/latest/USD",{signal:AbortSignal.timeout(3000)});
    if(!liveRes.ok) throw new Error("FX source unavailable; previous cache preserved");
    const liveJson=await liveRes.json() as {rates?:Record<string,number>;time_last_update_unix?:number};
    const issuedAt=Number(liveJson.time_last_update_unix)*1000;
    if(!Number.isFinite(issuedAt) || issuedAt>Date.now()+60_000 || Date.now()-issuedAt>48*3600_000) throw new Error("FX source timestamp is absent or stale");
    const currencies=['USD','KES','TZS','UGX','RWF','EUR','GBP','ZAR'];
    const rates=Object.fromEntries(currencies.map(currency=>{
      const rate=liveJson.rates?.[currency];
      if(typeof rate!=="number" || !Number.isFinite(rate) || rate<=0) throw new Error("FX feed has incomplete rates");
      return [currency,rate];
    }));
    const source="live-api";
    const fxPayload = {
      base: "USD",
      rates,
      source,
      syncedAt: new Date().toISOString(),
      sourceUrl:"https://open.er-api.com/v6/latest/USD",
      effectiveAt:new Date(issuedAt).toISOString(),
    };
    await cacheSet("fx_rates_usd", fxPayload, Math.max(1,Math.floor((48*3600_000-(Date.now()-issuedAt))/1000)));
    tasks.fx = {
      status: "ok",
      source,
      baseCurrency: "USD",
      currenciesTracked: Object.keys(rates).length,
      rates,
      syncedAt: fxPayload.syncedAt,
    };
  } catch (err) {
    tasks.fx = {
      status: "error",
      error: err instanceof Error ? err.message : "Unknown FX cache error",
    };
  }

  // Task 2: Supplier RFQ Expiry & Reminder Alerts
  try {
    const database = db();
    const now = new Date();
    const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    const expiredInvites = await database
      .select({ id: supplierInvitations.id, rfqId: supplierInvitations.rfqId })
      .from(supplierInvitations)
      .where(
        and(
          inArray(supplierInvitations.status, ["pending", "viewed"]),
          lt(supplierInvitations.expiresAt, now),
        ),
      );

    const expiringSoon = await database
      .select({
        id: supplierInvitations.id,
        supplierEmail: supplierInvitations.supplierEmail,
        rfqId: supplierInvitations.rfqId,
      })
      .from(supplierInvitations)
      .where(
        and(
          inArray(supplierInvitations.status, ["pending", "viewed"]),
          gt(supplierInvitations.expiresAt, now),
          lt(supplierInvitations.expiresAt, in48Hours),
        ),
      );

    // Auto-close issued RFQs where all deadlines have passed
    const closed = await database.execute(expiredRfqWrite());
    const closedRfqsCount = closed.rows.length;

    tasks.rfqAlerts = {
      status: "ok",
      expiredInvitesDetected: expiredInvites.length,
      remindersRequiredWithin48h: expiringSoon.length,
      staleRfqsClosed: closedRfqsCount,
    };
  } catch (err) {
    tasks.rfqAlerts = {
      status: "error",
      reason: err instanceof Error ? err.message : "Database unavailable or query failed",
    };
  }

  // Task 3: Solar & Weather Cache Warmup (NASA POWER Climatology)
  try {
    const warmedHubs: string[] = [];
    for (const hub of REGIONAL_SOLAR_HUBS) {
      try {
        const result = await fetchSolarResource(hub.lat, hub.lng);
        if (result.ok) {
          warmedHubs.push(`${hub.name} (${hub.country})`);
        }
      } catch {
        // Continue warming remaining hubs
      }
    }

    tasks.solarWeatherCache = {
      status: "ok",
      hubsConfigured: REGIONAL_SOLAR_HUBS.length,
      hubsWarmedCount: warmedHubs.length,
      locations: warmedHubs,
    };
  } catch (err) {
    tasks.solarWeatherCache = {
      status: "error",
      error: err instanceof Error ? err.message : "Solar warmup failed",
    };
  }

  // Task 4: EPRA / Utility Tariff Adjustments & Surcharge Verification
  try {
    const tariffCatalog = await loadKplcCatalog();
    const activeTariffs = tariffCatalog.profiles;
    const kplcTariff = activeTariffs.find(
      (t) => t.countryCode === "KE" && t.utility.includes("Kenya Power"),
    );

    const surchargeDate = tariffCatalog.surchargesEffectiveFrom;
    if(!kplcTariff?.structure.surcharges || Date.now()-Date.parse(surchargeDate)>90*86400_000 || Date.parse(surchargeDate)>Date.now()) throw new Error("No current dated surcharge evidence; previous cache preserved");
    const surcharges=kplcTariff.structure.surcharges;
    const tariffPayload = {
      utility: "Kenya Power and Lighting Company (KPLC)",
      country: "Kenya",
      regulatoryBody: "EPRA",
      surcharges,
      verifiedAt: surchargeDate,
      sourceUrl:kplcTariff.sourceUrl,
      sourceVersion:kplcTariff.version,
      activeTariffsCount: activeTariffs.length,
    };

    await cacheSet("tariff_surcharges_kplc", tariffPayload, Math.max(1,Math.min(86400*7,Math.floor((90*86400_000-(Date.now()-Date.parse(surchargeDate)))/1000))));

    tasks.epraTariffAdjustments = {
      status: "ok",
      regulatoryBody: "EPRA Kenya",
      activeTariffProfilesCount: activeTariffs.length,
      verifiedAt: tariffPayload.verifiedAt,
      passThroughCharges: {
        fuelEnergyCostMinor: surcharges.fccPerKwhMinor,
        ferfaMinor: surcharges.ferfaPerKwhMinor,
        inflationAdjustmentMinor: surcharges.infaPerKwhMinor,
      },
    };
  } catch (err) {
    tasks.epraTariffAdjustments = {
      status: "error",
      error: err instanceof Error ? err.message : "Tariff adjustment evaluation failed",
    };
  }

  // Task 5: Database Hygiene & Audit Log Archival
  try {
    const database = db();
    const now = new Date();
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    // 1. Purge expired MPESA OAuth tokens
    const purgedTokens = await database
      .delete(mpesaAuthTokens)
      .where(lt(mpesaAuthTokens.expiresAt, now))
      .returning({ id: mpesaAuthTokens.id });

    // 2. Purge soft-deleted scenarios older than 90 days
    const purgedScenarios = await database
      .delete(scenarios)
      .where(and(isNotNull(scenarios.deletedAt), lt(scenarios.deletedAt, ninetyDaysAgo)))
      .returning({ id: scenarios.id });

    // 3. Purge soft-deleted assets older than 90 days
    const expiredAssets = await database.select({ id: uploadedAssets.id, objectKey: uploadedAssets.objectKey })
      .from(uploadedAssets)
      .where(and(isNotNull(uploadedAssets.deletedAt), lt(uploadedAssets.deletedAt, ninetyDaysAgo)));
    const purgedAssets: string[] = [];
    // Storage first: retain the tombstone on failure so the next run can retry.
    for (const asset of expiredAssets) {
      await del(asset.objectKey);
      await database.delete(uploadedAssets).where(and(eq(uploadedAssets.id, asset.id), isNotNull(uploadedAssets.deletedAt)));
      purgedAssets.push(asset.id);
    }

    // 4. Inspect audit logs older than 90 days for archival readiness
    const oldAuditEvents = await database
      .select({ id: auditEvents.id })
      .from(auditEvents)
      .where(lt(auditEvents.createdAt, ninetyDaysAgo));

    tasks.databaseHygiene = {
      status: "ok",
      purgedExpiredTokens: purgedTokens.length,
      purgedSoftDeletedScenarios: purgedScenarios.length,
      purgedSoftDeletedAssets: purgedAssets.length,
      archivedAuditLogsEligible: oldAuditEvents.length,
    };
  } catch (err) {
    tasks.databaseHygiene = {
      status: "skipped",
      reason: err instanceof Error ? err.message : "Database unavailable or query failed",
    };
  }

  const durationMs = Date.now() - startedAt;

  logger.info("consolidated daily-maintenance run completed", {
    durationMs,
    fx: tasks.fx?.status,
    rfqs: tasks.rfqAlerts?.status,
    solar: tasks.solarWeatherCache?.status,
    tariffs: tasks.epraTariffAdjustments?.status,
    hygiene: tasks.databaseHygiene?.status,
  });

  const ok = Object.values(tasks).every(task => task.status === "ok");
  // Persist the outcome so /api/operations/status can report failed or missing runs.
  await recordHeartbeat(MAINTENANCE_COMPONENT, ok ? "ok" : "failed", {
    failedTasks: Object.entries(tasks).filter(([, task]) => task.status !== "ok").map(([name]) => name),
    durationMs,
  });
  return NextResponse.json({
    ok,
    timestamp: new Date().toISOString(),
    durationMs,
    tasks,
  }, { status: ok ? 200 : 503 });
}

export async function GET(req: Request) {
  return handleMaintenance(req);
}

export async function POST(req: Request) {
  return handleMaintenance(req);
}
