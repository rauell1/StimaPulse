import { z } from "zod";
import { previewInputsSchema } from "./schema";

const unavailableSchema = z.object({
  status: z.literal("unavailable"),
  reasonCode: z.enum(["not-configured", "timeout", "upstream-error", "validation-failed"]),
  message: z.string().min(1),
});

const provenanceSchema = z.object({
  service: z.string().min(1),
  modelVersion: z.string().min(1),
  generatedAt: z.iso.datetime(),
  inputHash: z.string().regex(/^[a-f0-9]{64}$/),
});

export const forecastRequestSchema = z.object({
  contractVersion: z.literal("1"),
  inputs: previewInputsSchema,
  horizonDays: z.number().int().min(1).max(365),
  quantiles: z.array(z.enum(["p10", "p50", "p90"])).min(1),
});

export const forecastResponseSchema = z.union([
  unavailableSchema,
  z.object({
    status: z.literal("available"),
    provenance: provenanceSchema,
    days: z.array(z.object({
      day: z.number().int().positive(),
      solarKwh: z.object({ p10: z.number().min(0), p50: z.number().min(0), p90: z.number().min(0) }),
      demandKwh: z.object({ p10: z.number().min(0), p50: z.number().min(0), p90: z.number().min(0) }),
    })),
  }),
]);

export const optimizationRequestSchema = z.object({
  contractVersion: z.literal("1"),
  inputs: previewInputsSchema,
  objective: z.enum(["lowest-lifecycle-cost", "highest-resilience", "balanced"]),
  maximumCapexMinor: z.number().int().min(0).nullable(),
  minimumRenewableFrac: z.number().min(0).max(1).nullable(),
});

export const scientificValidationRequestSchema = z.object({
  contractVersion: z.literal("1"),
  inputs: previewInputsSchema,
  metrics: z.array(z.object({
    name: z.string().min(1),
    actual: z.number().finite(),
    toleranceFrac: z.number().min(0).max(1),
  })).min(1),
});

export const optimizationResponseSchema = z.union([
  unavailableSchema,
  z.object({
    status: z.literal("available"),
    provenance: provenanceSchema,
    candidates: z.array(z.object({
      id: z.string().min(1),
      rank: z.number().int().positive(),
      explanation: z.string().min(1),
      objectiveValueMinor: z.number().int(),
      bindingConstraints: z.array(z.string()),
      inputs: previewInputsSchema,
    })).min(1),
  }),
]);

export const scientificValidationResponseSchema = z.union([
  unavailableSchema,
  z.object({
    status: z.literal("available"),
    provenance: provenanceSchema,
    referenceEngine: z.enum(["pvlib", "sam"]),
    metrics: z.array(z.object({
      name: z.string().min(1),
      actual: z.number(),
      reference: z.number(),
      toleranceFrac: z.number().min(0),
      passed: z.boolean(),
    })).min(1),
  }),
]);

export type ForecastRequest = z.infer<typeof forecastRequestSchema>;
export type ForecastResponse = z.infer<typeof forecastResponseSchema>;
export type OptimizationRequest = z.infer<typeof optimizationRequestSchema>;
export type OptimizationResponse = z.infer<typeof optimizationResponseSchema>;
export type ScientificValidationRequest = z.infer<typeof scientificValidationRequestSchema>;
export type ScientificValidationResponse = z.infer<typeof scientificValidationResponseSchema>;

export function serviceUnavailable(message: string): z.infer<typeof unavailableSchema> {
  return { status: "unavailable", reasonCode: "not-configured", message };
}
