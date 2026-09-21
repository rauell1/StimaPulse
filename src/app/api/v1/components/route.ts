import { NextResponse } from "next/server";
import { apiError, apiOk } from "@/lib/api/responses";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category")?.toLowerCase();

    let data: unknown;
    if (category === "panels" || category === "pv") {
      data = DEFAULT_SIZING_CATALOG.panels;
    } else if (category === "inverters") {
      data = DEFAULT_SIZING_CATALOG.inverters;
    } else if (category === "batteries" || category === "storage") {
      data = DEFAULT_SIZING_CATALOG.batteries;
    } else if (category === "cost-book" || category === "pricing") {
      data = DEFAULT_SIZING_CATALOG.costBook;
    } else {
      data = {
        panels: DEFAULT_SIZING_CATALOG.panels,
        inverters: DEFAULT_SIZING_CATALOG.inverters,
        batteries: DEFAULT_SIZING_CATALOG.batteries,
        costBook: DEFAULT_SIZING_CATALOG.costBook,
        governance: DEFAULT_SIZING_CATALOG.governance,
      };
    }

    const res = apiOk({
      data,
      meta: {
        version: DEFAULT_SIZING_CATALOG.governance.sourceRevision,
        source: DEFAULT_SIZING_CATALOG.governance.sourceTitle,
        itemCount: {
          panels: DEFAULT_SIZING_CATALOG.panels.length,
          inverters: DEFAULT_SIZING_CATALOG.inverters.length,
          batteries: DEFAULT_SIZING_CATALOG.batteries.length,
        },
      },
    });
    res.headers.set("access-control-allow-origin", "*");
    res.headers.set("access-control-allow-methods", "GET, OPTIONS");
    return res;
  } catch {
    return apiError(500, "internal_error", "Failed to retrieve equipment components.");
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
