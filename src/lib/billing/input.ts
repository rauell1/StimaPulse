import { z } from "zod";
import { moneyInputToMinor } from "@/features/workspace/money-input";
import { planExpiry } from "./plans";

export class PlanInputError extends Error {}
export const paidPlanSchema = z.enum(["pro", "enterprise"]);
export const paymentCurrencies = ["KES", "USD", "EUR", "GBP", "UGX", "TZS", "RWF"] as const;
export function paymentInput(form: FormData) {
  const schema = z.object({
    orgId: z.string().uuid(), planTier: z.enum(["free", "pro", "enterprise"]),
    requestId: z.union([z.literal(""), z.string().uuid()]).default(""),
    expiresAt: z.union([z.literal(""), z.string().date()]),
    paymentReference: z.string().trim().toUpperCase().max(100).default(""),
    amount: z.string().max(32).default(""),
    currency: z.enum(paymentCurrencies).default("KES"),
  });
  const result = schema.safeParse(Object.fromEntries(form));
  if (!result.success) throw new PlanInputError("Check the organization, plan, currency and expiry date.");
  const input = result.data;
  if (input.planTier === "free") {
    if (input.requestId) throw new PlanInputError("Decline the request separately, or confirm its requested paid plan.");
    return { ...input, expiresAtDate: null, amountMinor: null };
  }
  if (form.get("paymentConfirmed") !== "on") throw new PlanInputError("Confirm that payment was received before activating this plan.");
  if (!/^[A-Z0-9][A-Z0-9 ._:/-]{2,99}$/.test(input.paymentReference)) throw new PlanInputError("Enter the payment provider and a valid payment reference.");
  let amountMinor: number;
  try { amountMinor = moneyInputToMinor(input.amount, input.currency); }
  catch (error) { throw new PlanInputError(error instanceof Error ? error.message : "Check the payment amount."); }
  if (amountMinor < 1 || amountMinor >= 1e15) throw new PlanInputError("Enter a positive payment amount below the supported limit.");
  let expiresAtDate: Date;
  try { expiresAtDate = planExpiry(input.expiresAt); }
  catch (error) { throw new PlanInputError(error instanceof Error ? error.message : "Choose a valid expiry date."); }
  return { ...input, expiresAtDate, amountMinor: String(amountMinor) };
}
