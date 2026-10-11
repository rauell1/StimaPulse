import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

const run = (extra: Record<string, string>) => spawnSync(process.execPath, ["scripts/check-assistant.mjs"], {
  cwd: process.cwd(), encoding: "utf8", timeout: 5000,
  env: { ...process.env, NVIDIA_API_KEY: "", NVIDIA_DOCUMENT_API_KEY: "", AI_INPUT_MICROUSD_PER_MILLION_TOKENS: "", AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS: "", AI_DAILY_BUDGET_MICROUSD: "", ...extra },
});
it("fails before contacting the provider when the budget is missing, without exposing the key", () => {
  const result = run({ NVIDIA_DOCUMENT_API_KEY: "private-key" });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("blocked before contacting NVIDIA");
  expect(result.stderr).toContain("AI_DAILY_BUDGET_MICROUSD");
  expect(result.stderr + result.stdout).not.toContain("private-key");
});
it("checks the selected credential after budget validation", () => {
  const result = run({ AI_INPUT_MICROUSD_PER_MILLION_TOKENS: "1", AI_OUTPUT_MICROUSD_PER_MILLION_TOKENS: "2", AI_DAILY_BUDGET_MICROUSD: "5000000" });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("credentials_missing");
});
it("free mode reaches credential validation without monetary pricing", () => {
  const result = run({ AI_BILLING_MODE: "nvidia-free" });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("credentials_missing");
  expect(result.stderr).not.toContain("AI_DAILY_BUDGET_MICROUSD");
});
it("invalid free request limits block before provider access", () => {
  const result = run({ AI_BILLING_MODE: "nvidia-free", AI_DAILY_REQUEST_LIMIT: "0" });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("AI_DAILY_REQUEST_LIMIT");
});
