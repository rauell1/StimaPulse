import { z } from "zod";
import { optimizationProblemSchema } from "@/domain/optimizer";
import { previewInputsSchema, type PreviewInputs } from "@/domain/schema";
import { ENGINE_VERSION } from "@/domain/engine";
import { decisionServiceInputHash } from "@/domain/decision-service-transport";

export const storedOptimizationSchema = optimizationProblemSchema.extend({
  execution: z.object({
    inputs: previewInputsSchema,
    inputHash: z.string().regex(/^[a-f0-9]{64}$/),
    assumptionSetId: z.string().uuid(),
    engineVersion: z.string(),
    costCurrency: z.string().regex(/^[A-Z]{3}$/),
    costSource: z.string().trim().min(5).max(500),
    costReviewedAt: z.iso.date(),
    costReviewedBy: z.string().min(1),
  }),
});

export function snapshotOptimization(
  problem: z.infer<typeof optimizationProblemSchema>, inputs: PreviewInputs,
  evidence: Omit<z.infer<typeof storedOptimizationSchema>["execution"], "inputs" | "inputHash" | "engineVersion">,
) {
  if (evidence.costCurrency !== inputs.financial.currency) throw new Error("Cost currency must match the scenario currency.");
  if (evidence.costReviewedAt > new Date().toISOString().slice(0, 10)) throw new Error("Cost review date cannot be in the future.");
  return storedOptimizationSchema.parse({ ...problem, execution: {
    ...evidence, inputs, inputHash: decisionServiceInputHash(inputs), engineVersion: ENGINE_VERSION,
  } });
}

export function readOptimizationSnapshot(value: unknown) {
  const result = storedOptimizationSchema.safeParse(value);
  if (!result.success) throw new Error("This study has no verified input/cost snapshot. Create a new study with reviewed costs.");
  const execution = result.data.execution;
  if (execution.inputHash !== decisionServiceInputHash(execution.inputs) ||
      execution.costCurrency !== execution.inputs.financial.currency || execution.engineVersion !== ENGINE_VERSION) {
    throw new Error("The optimization snapshot does not match its inputs, currency or engine version.");
  }
  return result.data;
}
