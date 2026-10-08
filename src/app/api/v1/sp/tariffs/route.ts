import { NextResponse } from "next/server";
import { apiError, apiOk } from "@/lib/api/responses";
import {
  getApprovedTariffBySlug,
} from "@/domain/tariffs";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");
    const country = searchParams.get("country")?.toUpperCase();
    const catalog = await loadKplcCatalog();

    if (slug) {
      const tariff = catalog.profiles.find(profile => profile.slug === slug) ?? getApprovedTariffBySlug(slug);
      if (!tariff) {
        return apiError(404, "tariff_not_found", `Tariff profile '${slug}' was not found.`);
      }
      const res = apiOk({ data: tariff });
      res.headers.set("access-control-allow-origin", "*");
      res.headers.set("access-control-allow-methods", "GET, OPTIONS");
      return res;
    }

    const tariffs = country
      ? catalog.profiles.filter(profile => profile.countryCode === country)
      : catalog.profiles;

    const res = apiOk({
      data: tariffs,
      meta: {
        total: tariffs.length,
        countries: Array.from(new Set(catalog.profiles.map((t) => t.countryCode))),
        source: catalog.source,
        updatedAt: catalog.updatedAt,
        surchargesEffectiveFrom: catalog.surchargesEffectiveFrom,
      },
    });
    res.headers.set("access-control-allow-origin", "*");
    res.headers.set("access-control-allow-methods", "GET, OPTIONS");
    return res;
  } catch {
    return apiError(500, "internal_error", "Failed to retrieve regional tariffs.");
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "Content-Type, Authorization",
    },
  });
}
