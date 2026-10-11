import "server-only";
import { z } from "zod";
import { previewInputsSchema, type PreviewInputs } from "@/domain/schema";
import { solarScienceResponseSchema, monitoringResponseSchema, monitoringReadingSchema } from "@/domain/solar-science";
import { callDecisionService } from "@/domain/decision-service-transport";
import { serverEnv } from "@/lib/config/env";

const solarRequestSchema = z.object({ contractVersion: z.literal("1"), inputs: previewInputsSchema });
const monitoringRequestSchema = solarRequestSchema.extend({
  readings: z.array(monitoringReadingSchema).min(2).max(35136), sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  reference: z.object({ startAt: z.iso.datetime({ offset: true }), solarAcKw: z.array(z.number().finite().min(0)).length(8760) }).nullable(),
  advanced: z.boolean(),
});
function options(path: string, timeoutMs: number) {
  const env = serverEnv();
  return { url: env.SOLAR_SCIENCE_SERVICE_URL ? new URL(path, env.SOLAR_SCIENCE_SERVICE_URL).toString() : undefined,
    token: env.DECISION_SERVICE_TOKEN, timeoutMs };
}
export function requestSolarScience(inputs: PreviewInputs) {
  if (!inputs.solarResource.study?.locationConfirmed) return Promise.resolve({ status: "unavailable" as const, reasonCode: "not-configured" as const, message: "Add and confirm the site location to enable an hourly solar assessment." });
  return callDecisionService({ contractVersion: "1" as const, inputs }, solarRequestSchema, solarScienceResponseSchema, options("/api/v1/solar", inputs.solarResource.study.mode === "carport" ? 42_000 : 15_000));
}
export function requestMonitoring(request: z.infer<typeof monitoringRequestSchema>) {
  return callDecisionService(request, monitoringRequestSchema, monitoringResponseSchema, options("/api/v1/monitoring", 40_000));
}
