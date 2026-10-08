import { createHash, timingSafeEqual } from "node:crypto";
import { runtimeConfig } from "@/lib/config/runtime";
import { kplcSyncStore } from "@/lib/tariffs/kplc-store";
import { syncKplcTariffs } from "@/lib/tariffs/kplc-sync";
import { TariffSourceError } from "@/lib/tariffs/stimatracker-parser";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  try {
    const secret = runtimeConfig().CRON_SECRET;
    if (!secret) return json({ job: "kplc-tariff-sync", status: "unavailable", code: "cron_secret_missing" }, 503);
    const digest = (value: string) => createHash("sha256").update(value).digest();
    if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
      return json({ error: "Unauthorized" }, 401);
    }
    return json(await syncKplcTariffs(kplcSyncStore));
  } catch (error) {
    return json({ job: "kplc-tariff-sync", status: "failed",
      code: error instanceof TariffSourceError ? error.code : "configuration_or_database_unavailable",
      message: "Prices were not updated. Previously published prices are unchanged." }, 503);
  }
}
