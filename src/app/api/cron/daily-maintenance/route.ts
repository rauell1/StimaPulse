import { NextResponse } from "next/server";
import { and, gt, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { mpesaAuthTokens, supplierInvitations } from "@/db/schema";
import { cacheSet } from "@/lib/cache/redis";
import { logger } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const DEFAULT_FX_BENCHMARKS: Record<string, number> = {
  USD: 1.0,
  KES: 130.0,
  TZS: 2600.0,
  UGX: 3750.0,
  RWF: 1300.0,
  EUR: 0.92,
  GBP: 0.79,
  ZAR: 18.5,
};

interface MaintenanceTaskResult {
  status: "ok" | "skipped" | "error";
  [key: string]: unknown;
}

export async function handleMaintenance(req: Request) {
  const startedAt = Date.now();
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    logger.error("daily-maintenance invoked but CRON_SECRET is not configured on server");
    return NextResponse.json(
      { error: "CRON_SECRET is not configured on this server" },
      { status: 500 },
    );
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    logger.warn("unauthorized daily-maintenance trigger attempt", {
      hasAuthHeader: Boolean(authHeader),
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const tasks: Record<string, MaintenanceTaskResult> = {};

  // Task 1: Foreign Exchange (FX) benchmark rates cache refresh
  try {
    const fxPayload = {
      base: "USD",
      rates: DEFAULT_FX_BENCHMARKS,
      syncedAt: new Date().toISOString(),
    };
    await cacheSet("fx_rates_usd", fxPayload, 172800); // 48-hour TTL
    tasks.fx = {
      status: "ok",
      baseCurrency: "USD",
      currenciesTracked: Object.keys(DEFAULT_FX_BENCHMARKS).length,
      syncedAt: fxPayload.syncedAt,
    };
  } catch (err) {
    tasks.fx = {
      status: "error",
      error: err instanceof Error ? err.message : "Unknown FX cache error",
    };
  }

  // Task 2: Supplier RFQ Invitation Expiry Monitoring
  try {
    const database = db();
    const now = new Date();
    const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    const expiredInvites = await database
      .select({ id: supplierInvitations.id })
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
      })
      .from(supplierInvitations)
      .where(
        and(
          inArray(supplierInvitations.status, ["pending", "viewed"]),
          gt(supplierInvitations.expiresAt, now),
          lt(supplierInvitations.expiresAt, in48Hours),
        ),
      );

    tasks.rfqInvitations = {
      status: "ok",
      expiredPendingCount: expiredInvites.length,
      expiringWithin48hCount: expiringSoon.length,
    };
  } catch (err) {
    tasks.rfqInvitations = {
      status: "skipped",
      reason: err instanceof Error ? err.message : "Database unavailable or query failed",
    };
  }

  // Task 3: Database & OAuth Token Hygiene (Expired MPESA tokens)
  try {
    const database = db();
    const now = new Date();
    const purged = await database
      .delete(mpesaAuthTokens)
      .where(lt(mpesaAuthTokens.expiresAt, now))
      .returning({ id: mpesaAuthTokens.id });

    tasks.tokenHygiene = {
      status: "ok",
      purgedExpiredMpesaTokens: purged.length,
    };
  } catch (err) {
    tasks.tokenHygiene = {
      status: "skipped",
      reason: err instanceof Error ? err.message : "Database unavailable or query failed",
    };
  }

  const durationMs = Date.now() - startedAt;

  logger.info("daily-maintenance run completed", {
    durationMs,
    fxStatus: tasks.fx?.status,
    rfqStatus: tasks.rfqInvitations?.status,
    tokenHygieneStatus: tasks.tokenHygiene?.status,
  });

  return NextResponse.json({
    ok: true,
    timestamp: new Date().toISOString(),
    durationMs,
    tasks,
  });
}

export async function GET(req: Request) {
  return handleMaintenance(req);
}

export async function POST(req: Request) {
  return handleMaintenance(req);
}
