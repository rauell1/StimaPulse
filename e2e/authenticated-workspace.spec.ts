import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { authenticatedStorageState } from "./auth-state";

const hasValidState = Boolean(authenticatedStorageState && existsSync(authenticatedStorageState));
test.skip(
  !hasValidState,
  "No authenticated session storage state available; skipping authenticated workspace specs.",
);
if (hasValidState && authenticatedStorageState) {
  test.use({ storageState: authenticatedStorageState });
}

for (const [route, heading] of [
  ["/workspace/decisions", "Move the recommendation toward implementation."],
  ["/workspace/simulate", "Explore technical behavior."],
  ["/workspace/water", "Water-energy intelligence."],
  ["/workspace/account", "Your account"],
] as const) {
  test(`${route} renders its authenticated surface without page errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page).not.toHaveURL(/\/auth\/sign-in/);
    await expect(page.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
    expect(errors).toEqual([]);
    const dimensions = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
  });
}

test("authenticated planning and report surfaces remain navigable", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
  await page.goto("/workspace/plan");
  await expect(page.getByRole("heading", { name: /your power needs|add a project first/i }).first()).toBeVisible();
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
  if (await navigation.isVisible()) {
    await expect(navigation.getByRole("link", { name: /new assessment/i })).toBeVisible();
    await expect(navigation.getByRole("link", { name: /manage projects/i })).toBeVisible();
    await navigation.locator("summary").filter({ hasText: "More tools" }).click();
    await expect(navigation.getByRole("link", { name: /try an idea/i })).toBeVisible();
  }
});

test("plan page loads scenario form with labeled controls", async ({ page }) => {
  await page.goto("/workspace/plan");
  await expect(page).not.toHaveURL(/sign-in/);
  // The plan surface has some kind of input or form control
  const controls = page.locator("input, select, textarea").first();
  await expect(controls).toBeVisible();
});

test("assessment steps keep answers and move keyboard focus", async ({ page }) => {
  await page.goto("/workspace/plan");
  const electricity = page.getByRole("spinbutton", { name: /daily electricity use/i });
  await electricity.fill("42");
  await page.getByRole("button", { name: "Continue to your system", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your system", exact: true })).toBeFocused();
  await expect(electricity).not.toBeVisible();
  await page.getByRole("button", { name: "Review your assessment", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review and save", exact: true })).toBeFocused();
  await page.getByLabel("Assessment name", { exact: true }).fill("Backup plan");
  await page.getByRole("button", { name: /your power needs/i }).click();
  await expect(electricity).toHaveValue("42");
  await page.getByRole("button", { name: /review and save/i }).click();
  await expect(page.getByLabel("Assessment name", { exact: true })).toHaveValue("Backup plan");
  await expect(page.getByRole("button", { name: "Save assessment", exact: true })).toBeVisible();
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
