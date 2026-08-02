import { expect, test } from "@playwright/test";

const storageState = process.env.E2E_AUTH_STORAGE_STATE;
test.skip(!storageState, "Set E2E_AUTH_STORAGE_STATE to a non-production authenticated browser state.");
test.use({ storageState });

test("authenticated planning and report surfaces remain navigable", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
  await page.goto("/workspace/plan");
  await expect(page.getByRole("heading", { name: /site|plan/i }).first()).toBeVisible();
  await page.goto("/workspace/projects");
  await expect(page.getByRole("heading", { name: /projects/i })).toBeVisible();
});
