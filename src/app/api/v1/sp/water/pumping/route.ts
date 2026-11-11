import { apiRateLimiter, getClientIp, rateLimitKey, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/responses";
import { sizeWaterPumpingSystem } from "@/domain/water-pumping-sizing";

export const dynamic = "force-dynamic";

const waterPumpingRequestSchema = z.object({
  staticWaterLevelM: z.coerce.number().min(0).max(1000),
  drawdownM: z.coerce.number().min(0).max(500),
  dischargeElevationM: z.coerce.number().min(0).max(500),
  dailyWaterDemandM3: z.coerce.number().min(0.1).max(50000),
  pipeLengthM: z.coerce.number().min(1).max(10000).optional(),
  pipeDiameterMm: z.coerce.number().min(10).max(500).optional(),
  pressureHeadM: z.coerce.number().min(0).max(200).optional().default(0),
  peakSunHours: z.coerce.number().min(1).max(12).optional().default(5.5),
  pumpEfficiency: z.coerce.number().min(0.2).max(1.0).optional().default(0.70),
  motorEfficiency: z.coerce.number().min(0.4).max(1.0).optional().default(0.90),
  pvDerateFrac: z.coerce.number().min(0.4).max(1.0).optional().default(0.80),
  capexMinor: z.coerce.number().int().min(0).optional(),
  fuelCostPerLMinor: z.coerce.number().int().min(0).optional(),
  projectYears: z.coerce.number().int().min(1).max(40).optional(),
  discountRateFrac: z.coerce.number().min(0).max(0.5).optional(),
  annualOmFracOfCapex: z.coerce.number().min(0).max(0.5).optional(),
  dieselLitersPerKwh: z.coerce.number().min(0.1).max(2).optional(),
  currency: z.string().optional().default("KES"),
});

export async function POST(request: Request) {
  const limit = await apiRateLimiter.check(rateLimitKey("public-calculation", getClientIp(request.headers)));
  if (limit.available === false) return rateLimitUnavailableResponse();
  if (!limit.allowed) return tooManyRequestsResponse(limit);
  try {
    const rawBody = await request.json().catch(() => ({}));
    const parseResult = waterPumpingRequestSchema.safeParse(rawBody);

    if (!parseResult.success) {
      return apiError(
        400,
        "invalid_request",
        `Validation failed: ${parseResult.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`,
      );
    }

    const result = sizeWaterPumpingSystem(parseResult.data);

    const res = apiOk({
      data: result,
      meta: {
        documentation: "https://stimapulse.com/api/docs#water-pumping",
        methodology: "Hazen-Williams Pipe Friction + MPPT PV Solar Hydraulic Match",
      },
    });
    res.headers.set("access-control-allow-origin", "*");
    res.headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
    res.headers.set("access-control-allow-headers", "Content-Type, Authorization");
    return res;
  } catch {
    return apiError(500, "internal_error", "An error occurred during solar water pumping sizing.");
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawQuery = {
      staticWaterLevelM: searchParams.get("staticWaterLevelM") ?? "40",
      drawdownM: searchParams.get("drawdownM") ?? "10",
      dischargeElevationM: searchParams.get("dischargeElevationM") ?? "10",
      dailyWaterDemandM3: searchParams.get("dailyWaterDemandM3") ?? "20",
      peakSunHours: searchParams.get("peakSunHours") ?? "5.5",
    };

    const parseResult = waterPumpingRequestSchema.safeParse(rawQuery);
    if (!parseResult.success) {
      return apiError(
        400,
        "invalid_request",
        `Validation failed: ${parseResult.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`,
      );
    }

    const result = sizeWaterPumpingSystem(parseResult.data);

    const res = apiOk({
      data: result,
      meta: {
        documentation: "https://stimapulse.com/api/docs#water-pumping",
      },
    });
    res.headers.set("access-control-allow-origin", "*");
    res.headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
    return res;
  } catch {
    return apiError(500, "internal_error", "An error occurred during solar water pumping sizing.");
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "Content-Type, Authorization",
    },
  });
}
