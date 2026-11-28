import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { authenticatedStorageState } from "./auth-state";
const required = process.env.E2E_REQUIRE_JOURNEY === "true";
const scenarioId = process.env.E2E_REVIEW_SCENARIO_ID;
const runId = process.env.E2E_REVIEW_RUN_ID;
const uuid = (value?: string) => Boolean(value && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value));
const isConfigured = () => Boolean(authenticatedStorageState && existsSync(authenticatedStorageState) && uuid(scenarioId) && uuid(runId));
if (authenticatedStorageState) test.use({ storageState: authenticatedStorageState });
// This gate reads an existing authorized fixture and downloads exports; it creates no projects or equipment revisions.
test("customer can review equipment, alternatives, results and a branded proposal", async ({ page, request }) => {
  test.setTimeout(120000);
  const configured = isConfigured();
  if (required && !configured) throw new Error("Required customer journey needs authenticated state plus E2E_REVIEW_SCENARIO_ID and E2E_REVIEW_RUN_ID for an authorized completed fixture.");
  test.skip(!configured, "Set a completed, authorized E2E project and run to verify the customer review journey.");
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/workspace/equipment"); await expect(page.getByRole("heading", { level: 1, name: "Equipment", exact: true })).toBeVisible();
  // The add form opens on demand; the AI extraction panel lives in its datasheet step.
  await page.getByRole("button", { name: "Add equipment", exact: true }).first().click();
  const extraction = page.getByRole("region", { name: "AI datasheet extraction" }); await expect(extraction).toBeVisible(); await expect(extraction.getByRole("button", { name: "Extract specifications with AI", exact: true })).toBeDisabled();
  await page.goto(`/workspace/projects/${scenarioId}/assessment`);
  await page.getByRole("button", { name: "Continue to your system", exact: true }).click();
  await page.getByText("Compare an equipment alternative", { exact: true }).click();
  const enable = page.getByRole("button", { name: "Enable equipment-based sizing", exact: true });
  if (await enable.count()) await enable.click();
  await expect(page.getByRole("heading", { name: "Current equipment", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review and calculate", exact: true }).last().click();
  await expect(page.getByRole("button", { name: "Calculate my system", exact: true })).toBeVisible();
  await page.goto(`/workspace/projects/${scenarioId}/report/${runId}`);
  await expect(page.getByText(/^Check with your installer/).first()).toBeVisible();
  await page.getByText("Compare measured generation and consumption", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Review CSV before saving" })).toBeVisible();
  await page.goto(`/workspace/projects/${scenarioId}/proposal/${runId}`);
  await expect(page.getByRole("heading", { name: "Inside this proposal" })).toBeVisible();
  await expect(page.getByText("Decision checks before procurement", { exact: true }).first()).toBeVisible();
  for (const format of ["pdf", "docx"]) { const response = await request.get(`/api/runs/${runId}/export/${format}`); expect(response.ok()).toBe(true); expect(response.headers()["content-type"]).toContain(format === "pdf" ? "application/pdf" : "wordprocessingml"); }
  expect(errors).toEqual([]);
});
