import { expect, it } from "vitest";
import { assistantFailure } from "./assistant-failure";
import { assistantErrorText } from "@/features/assistant/error-text";
import { assistantBudgetHealth } from "./budget-health";

it("shows missing and invalid budgets in admin health without exposing values", () => {
  expect(assistantBudgetHealth({}).status).toBe("error");
  const config = { AI_INPUT_MICROUSD_PER_MILLION_TOKENS: "1", AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS: "2", AI_DAILY_BUDGET_MICROUSD: "5000000" };
  expect(assistantBudgetHealth(config).status).toBe("configured");
  expect(assistantBudgetHealth({ ...config, AI_DAILY_BUDGET_MICROUSD: "0" }).status).toBe("error");
  expect(assistantBudgetHealth({ ...config, AI_DAILY_BUDGET_MICROUSD: "5000001.5" }).status).toBe("error");
  expect(assistantBudgetHealth({ ...config, AI_DAILY_BUDGET_MICROUSD: "private-value" }).details).not.toContain("private-value");
});

it("distinguishes missing budget configuration from provider failure", () => {
  expect(assistantFailure(new Error("AI budget pricing is not configured")).code).toBe("ai_budget_not_configured");
  expect(assistantFailure(new Error("Invalid runtime configuration: secret-value")).code).toBe("ai_configuration_invalid");
});
it.each([[401, "provider_access_denied"], [402, "ai_credits_exhausted"], [403, "provider_access_denied"], [429, "provider_rate_limited"], [400, "provider_request_rejected"], [404, "provider_request_rejected"], [422, "provider_request_rejected"], [502, "provider_service_error"]])("classifies status %s without exposing provider contents", (statusCode, code) => {
  const result = assistantFailure(Object.assign(new Error("Bearer secret-value; private document"), { statusCode }));
  expect(result.code).toBe(code);
  expect(JSON.stringify(result)).not.toMatch(/secret-value|private document/);
});

it("extracts provider status from status property, nested cause, or message", () => {
  expect(assistantFailure(Object.assign(new Error("call failed"), { status: 402 })).code).toBe("ai_credits_exhausted");
  expect(assistantFailure(new Error("call failed", { cause: { statusCode: 401 } })).code).toBe("provider_access_denied");
  expect(assistantFailure(new Error("NVIDIA API returned error 402: Insufficient credits")).code).toBe("ai_credits_exhausted");
});
it("handles timeouts and unknown failures safely", () => {
  expect(assistantFailure(new DOMException("expired", "TimeoutError")).code).toBe("provider_timeout");
  expect(assistantFailure(new Error("private database details")).code).toBe("assistant_unavailable");
});
it("renders the server message instead of raw transport JSON", () => {
  expect(assistantErrorText('{"error":"Please contact your administrator. Reference: abc","code":"ai_budget_not_configured"}')).toBe("Please contact your administrator. Reference: abc");
  expect(assistantErrorText("Streaming failed. Reference: abc")).toBe("Streaming failed. Reference: abc");
  expect(assistantErrorText("")).toContain("could not respond");
});
it("shows bounded free usage without requiring monetary prices", () => {
  expect(assistantBudgetHealth({ AI_BILLING_MODE: "nvidia-free" }).status).toBe("ok");
  expect(assistantBudgetHealth({ AI_BILLING_MODE: "nvidia-free", AI_DAILY_REQUEST_LIMIT: "0" }).status).toBe("error");
  expect(assistantBudgetHealth({ AI_BILLING_MODE: "unknown" }).status).toBe("error");
});
