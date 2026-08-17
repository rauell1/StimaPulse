import { z } from "zod";
import { serverEnv } from "../config/env";

export const optimizationRequestSchema = z.object({
  country_code: z.string(),
  daily_load_kwh: z.number(),
});
export type OptimizationRequest = z.infer<typeof optimizationRequestSchema>;

export const optimizationResponseSchema = z.object({
  status: z.string(),
  message: z.string(),
  recommended_pv_kwp: z.number(),
  recommended_battery_kwh: z.number(),
});
export type OptimizationResponse = z.infer<typeof optimizationResponseSchema>;

export async function runOptimization(
  request: OptimizationRequest,
): Promise<OptimizationResponse> {
  const env = serverEnv();
  const url = env.OPTIMIZATION_SERVICE_URL;

  if (!url) {
    throw new Error(
      "Optimization failed: OPTIMIZATION_SERVICE_URL is not configured.",
    );
  }

  const response = await fetch(`${url.replace(/\/$/, "")}/api/v1/optimize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // Include authorization token if the blueprint specifies it in the future
      ...(env.DECISION_SERVICE_TOKEN && {
        Authorization: `Bearer ${env.DECISION_SERVICE_TOKEN}`,
      }),
    },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(30000), // 30-second timeout for optimization
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "Unknown error");
    throw new Error(`Optimization service HTTP ${response.status}: ${errorText}`);
  }

  const rawJson = await response.json();
  const parsed = optimizationResponseSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new Error("Optimization service returned malformed response.");
  }

  return parsed.data;
}
