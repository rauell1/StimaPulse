import { NextResponse } from "next/server";
import { apiError, apiOk } from "@/lib/api/responses";
import { runPreview } from "@/domain/engine";
import { previewInputsSchema } from "@/domain/schema";
import { baseFixture } from "@/domain/engine/fixtures";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => ({}));
    const base = baseFixture();

    // Deep merge rawBody over base defaults if partial inputs provided
    const merged = {
      ...base,
      ...rawBody,
      site: { ...base.site, ...(rawBody.site ?? {}) },
      solarResource: { ...base.solarResource, ...(rawBody.solarResource ?? {}) },
      pv: { ...base.pv, ...(rawBody.pv ?? {}) },
      inverter: { ...base.inverter, ...(rawBody.inverter ?? {}) },
      battery: { ...base.battery, ...(rawBody.battery ?? {}) },
      grid: { ...base.grid, ...(rawBody.grid ?? {}) },
      tariff: { ...base.tariff, ...(rawBody.tariff ?? {}) },
      ev: { ...base.ev, ...(rawBody.ev ?? {}) },
      financial: { ...base.financial, ...(rawBody.financial ?? {}) },
    };

    const parseResult = previewInputsSchema.safeParse(merged);
    if (!parseResult.success) {
      return apiError(
        400,
        "invalid_request",
        `Validation failed: ${parseResult.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`,
      );
    }

    const result = runPreview(parseResult.data);

    const res = apiOk({
      data: result,
      meta: {
        documentation: "https://solar.rauell.systems/api/docs#simulate",
        engine: result.metadata.engineName,
        version: result.metadata.engineVersion,
        authority: result.metadata.authority,
      },
    });
    res.headers.set("access-control-allow-origin", "*");
    res.headers.set("access-control-allow-methods", "POST, OPTIONS");
    res.headers.set("access-control-allow-headers", "Content-Type, Authorization");
    return res;
  } catch {
    return apiError(500, "internal_error", "An error occurred during simulation dispatch.");
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "Content-Type, Authorization",
    },
  });
}
