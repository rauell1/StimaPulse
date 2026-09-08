import { describe, expect, it } from "vitest";
import { POST as initiateMpesa } from "@/app/api/billing/mpesa/initiate/route";
import { POST as mpesaRoot } from "@/app/api/webhooks/mpesa/route";
import { POST as confirmC2b } from "@/app/api/webhooks/mpesa/c2b/confirmation/route";
import { POST as validateC2b } from "@/app/api/webhooks/mpesa/c2b/validation/route";
import { POST as resultB2c } from "@/app/api/webhooks/mpesa/b2c/result/route";
import { POST as timeoutB2c } from "@/app/api/webhooks/mpesa/b2c/timeout/route";
import { POST as stripeWebhook } from "@/app/api/webhooks/stripe/route";

describe("billing route release gate", () => {
  it.each([
    ["M-Pesa initiate", initiateMpesa],
    ["M-Pesa root", mpesaRoot],
    ["M-Pesa C2B confirmation", confirmC2b],
    ["M-Pesa C2B validation", validateC2b],
    ["M-Pesa B2C result", resultB2c],
    ["M-Pesa B2C timeout", timeoutB2c],
    ["Stripe webhook", stripeWebhook],
  ])("keeps %s disabled", async (_name, handler) => {
    const response = await handler();
    expect(response.status).toBe(503);
  });
});
