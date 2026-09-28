import { apiRateLimiter, getClientIp, rateLimitKey, rateLimitUnavailableResponse, tooManyRequestsResponse } from "@/lib/security/rate-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/responses";
import {
  evaluateBatteryHealth,
  type BatteryChemistry,
} from "@/domain/battery-health";

export const dynamic = "force-dynamic";

const batteryHealthRequestSchema = z.object({
  usableKwh: z.coerce.number().min(0).max(100000),
  maxChargeKw: z.coerce.number().min(0).max(50000).optional(),
  maxDischargeKw: z.coerce.number().min(0).max(50000).optional(),
  socByHour: z
    .array(z.coerce.number().min(0).max(1))
    .min(2)
    .max(168)
    .optional(),
  ambientTempC: z.coerce.number().min(-30).max(65).optional().default(25),
  chemistry: z.enum(["LFP", "NMC", "LeadAcid"]).optional().default("LFP"),
  capexMinor: z.coerce.number().int().min(0).optional(),
  replacementCostMinor: z.coerce.number().int().min(0).optional(),
  eolRetentionFraction: z.coerce.number().min(0.5).max(0.95).optional().default(0.80),
  projectionYears: z.coerce.number().int().min(5).max(25).optional().default(15),
});

// Default canonical 24-hour solar-plus-storage cycling curve if caller provides none
const DEFAULT_24H_SOC = [
  0.50, 0.45, 0.40, 0.35, 0.30, 0.25, // 00:00 - 05:00 Night baseline
  0.30, 0.42, 0.60, 0.82, 0.95, 1.00, // 06:00 - 11:00 Solar charging
  1.00, 0.98, 0.92, 0.86, 0.80, 0.74, // 12:00 - 17:00 Afternoon float
  0.68, 0.62, 0.58, 0.54, 0.52, 0.50, // 18:00 - 23:00 Evening peak discharge
];

export async function POST(request: Request) {
  const limit = await apiRateLimiter.check(rateLimitKey("public-calculation", getClientIp(request.headers)));
  if (limit.available === false) return rateLimitUnavailableResponse();
  if (!limit.allowed) return tooManyRequestsResponse(limit);
  try {
    const rawBody = await request.json().catch(() => ({}));
    const parseResult = batteryHealthRequestSchema.safeParse(rawBody);

    if (!parseResult.success) {
      return apiError(
        400,
        "invalid_request",
        `Validation failed: ${parseResult.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`,
      );
    }

    const data = parseResult.data;
    const maxChargeKw = data.maxChargeKw ?? data.usableKwh * 0.5;
    const maxDischargeKw = data.maxDischargeKw ?? data.usableKwh * 0.5;
    const socByHour = data.socByHour && data.socByHour.length >= 2 ? data.socByHour : DEFAULT_24H_SOC;

    const result = evaluateBatteryHealth({
      usableKwh: data.usableKwh,
      maxChargeKw,
      maxDischargeKw,
      socByHour,
      ambientTempC: data.ambientTempC,
      chemistry: data.chemistry as BatteryChemistry,
      capexMinor: data.capexMinor,
      replacementCostMinor: data.replacementCostMinor,
      eolRetentionFraction: data.eolRetentionFraction,
      projectionYears: data.projectionYears,
    });

    const res = apiOk({
      data: result,
      meta: {
        documentation: "https://solar.rauell.systems/api/docs#battery-health",
        methodology: "ASTM E1049-85 Rainflow + Arrhenius Thermal Degradation + Wöhler Cycle Fatigue",
      },
    });
    res.headers.set("access-control-allow-origin", "*");
    res.headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
    res.headers.set("access-control-allow-headers", "Content-Type, Authorization");
    return res;
  } catch {
    return apiError(500, "internal_error", "An error occurred during battery health evaluation.");
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawQuery = {
      usableKwh: searchParams.get("usableKwh") ?? "50",
      ambientTempC: searchParams.get("ambientTempC") ?? "25",
      chemistry: searchParams.get("chemistry") ?? "LFP",
      maxChargeKw: searchParams.get("maxChargeKw") ?? undefined,
      maxDischargeKw: searchParams.get("maxDischargeKw") ?? undefined,
      projectionYears: searchParams.get("projectionYears") ?? "15",
    };

    const parseResult = batteryHealthRequestSchema.safeParse(rawQuery);
    if (!parseResult.success) {
      return apiError(
        400,
        "invalid_request",
        `Validation failed: ${parseResult.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ")}`,
      );
    }

    const data = parseResult.data;
    const maxChargeKw = data.maxChargeKw ?? data.usableKwh * 0.5;
    const maxDischargeKw = data.maxDischargeKw ?? data.usableKwh * 0.5;

    const result = evaluateBatteryHealth({
      usableKwh: data.usableKwh,
      maxChargeKw,
      maxDischargeKw,
      socByHour: DEFAULT_24H_SOC,
      ambientTempC: data.ambientTempC,
      chemistry: data.chemistry as BatteryChemistry,
      projectionYears: data.projectionYears,
    });

    const res = apiOk({
      data: result,
      meta: {
        documentation: "https://solar.rauell.systems/api/docs#battery-health",
        methodology: "ASTM E1049-85 Rainflow + Arrhenius Thermal Degradation + Wöhler Cycle Fatigue",
      },
    });
    res.headers.set("access-control-allow-origin", "*");
    res.headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
    return res;
  } catch {
    return apiError(500, "internal_error", "An error occurred during battery health evaluation.");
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
