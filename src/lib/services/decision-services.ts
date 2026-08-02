import "server-only";
import { callDecisionService } from "@/domain/decision-service-transport";
import {
  forecastRequestSchema,
  forecastResponseSchema,
  optimizationRequestSchema,
  optimizationResponseSchema,
  scientificValidationRequestSchema,
  scientificValidationResponseSchema,
  type ForecastRequest,
  type ForecastResponse,
  type OptimizationRequest,
  type OptimizationResponse,
  type ScientificValidationRequest,
  type ScientificValidationResponse,
} from "@/domain/external-services";
import { serverEnv } from "@/lib/config/env";

export function requestForecast(request: ForecastRequest): Promise<ForecastResponse> {
  const env = serverEnv();
  return callDecisionService(request, forecastRequestSchema, forecastResponseSchema, {
    url: env.FORECAST_SERVICE_URL,
    token: env.DECISION_SERVICE_TOKEN,
  });
}

export function requestOptimization(
  request: OptimizationRequest,
): Promise<OptimizationResponse> {
  const env = serverEnv();
  return callDecisionService(request, optimizationRequestSchema, optimizationResponseSchema, {
    url: env.OPTIMIZATION_SERVICE_URL,
    token: env.DECISION_SERVICE_TOKEN,
  });
}

export function requestScientificValidation(
  request: ScientificValidationRequest,
): Promise<ScientificValidationResponse> {
  const env = serverEnv();
  return callDecisionService(
    request,
    scientificValidationRequestSchema,
    scientificValidationResponseSchema,
    {
      url: env.SCIENTIFIC_VALIDATION_SERVICE_URL,
      token: env.DECISION_SERVICE_TOKEN,
    },
  );
}
