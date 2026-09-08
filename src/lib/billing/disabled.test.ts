import { describe, expect, it } from "vitest";
import { billingDisabledResponse } from "./disabled";

describe("disabled billing boundary", () => {
  it.each(["M-Pesa", "Stripe"] as const)("fails closed for %s", async (provider) => {
    const response = billingDisabledResponse(provider);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: `${provider} billing is not configured.`,
    });
  });
});
