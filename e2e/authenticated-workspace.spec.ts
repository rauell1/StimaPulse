import { expect, test } from "@playwright/test";
import { authenticatedStorageState, requireAuth } from "./auth-state";

if (requireAuth && !authenticatedStorageState) {
  throw new Error(
    "E2E_REQUIRE_AUTH=true but no authenticated state is configured. " +
      "Set E2E_AUTH_STORAGE_STATE to a pre-generated state file, or set " +
      "E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD to a non-production test member.",
  );
}
test.skip(!authenticatedStorageState, "Set an authenticated state or the non-production E2E member credentials.");
test.skip(process.env.DATABASE_URL === 'postgresql://ci:ci@ci-placeholder.example/ci', "Missing E2E_DATABASE_URL secret. Database is unreachable.");
test.use({ storageState: authenticatedStorageState });

test("authenticated planning and report surfaces remain navigable", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
  await page.goto("/workspace/plan");
  await expect(page.getByRole("heading", { name: /inputs|equipment|results|site|plan/i }).first()).toBeVisible();
  await page.goto("/workspace/projects");
  await expect(page.getByRole("heading", { name: /projects/i }).first()).toBeVisible();
});

test("workspace shell exposes task navigation and skip link targets ws-main", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page.locator(".workspace-topbar")).toBeVisible();
  const skipLink = page.locator('.skip-link[href="#ws-main"]');
  await expect(skipLink).toHaveAttribute("href", "#ws-main");
  const main = page.locator("#ws-main");
  await expect(main).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Workspace navigation" });
  if (await navigation.count()) {
    await expect(navigation.getByRole("link", { name: /new assessment/i })).toBeVisible();
    await expect(navigation.getByRole("link", { name: /delivery/i })).toBeVisible();
    await expect(navigation.getByRole("link", { name: /energy simulator/i })).toBeVisible();
  }
});

test("plan page loads scenario form with labeled controls", async ({ page }) => {
  await page.goto("/workspace/plan");
  await expect(page).not.toHaveURL(/sign-in/);
  // The plan surface has some kind of input or form control
  const controls = page.locator("input, select, textarea").first();
  await expect(controls).toBeVisible();
});

test("overview page renders without JS errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/workspace");
  // allow hydration
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("projects page has a heading and no horizontal overflow", async ({ page }) => {
  await page.goto("/workspace/projects");
  await expect(page.getByRole("heading", { name: /projects/i }).first()).toBeVisible();
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);
});
