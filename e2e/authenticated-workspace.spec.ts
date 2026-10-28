import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { authenticatedStorageState, requireAuth } from "./auth-state";

if (authenticatedStorageState) test.use({ storageState: authenticatedStorageState });
test.beforeEach(() => {
  const valid = Boolean(authenticatedStorageState && existsSync(authenticatedStorageState));
  if (requireAuth && !valid) throw new Error("Required workspace coverage needs authenticated E2E state.");
  test.skip(!valid, "No authenticated session storage state available.");
});

for (const [route, heading] of [
  ["/workspace/decisions", "Choose the option you want quotes or costs for"],
  ["/workspace/simulate", "Try a change without saving"],
  ["/workspace/water", "Plan borehole pumping"],
  ["/workspace/account", "Your account"],
  ["/workspace/projects/compare", "Compare two options"],
  ["/workspace/electricity-prices", "Electricity prices we use"],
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
    await expect(navigation.getByRole("link", { name: /^new design/i })).toBeVisible();
    await expect(navigation.getByRole("link", { name: /^projects/i })).toBeVisible();
    await expect(navigation.getByRole("link", { name: /^equipment/i })).toBeVisible();
    // The older planning entry points are folded under "Other ways to plan".
    await navigation.getByText("Other ways to plan").click();
    await expect(navigation.getByRole("link", { name: /full assessment/i })).toBeVisible();
    await expect(navigation.getByRole("link", { name: /quick quote/i })).toBeVisible();
    await expect(navigation.getByRole("link", { name: /try an idea/i })).toBeVisible();
  }
});

test("/account opens the workspace account page for organization members", async ({ page }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/workspace\/account$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your account", exact: true })).toBeVisible();
});

test("StimaPulse AI is reachable from the sidebar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workspace/projects");
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("link", { name: /ask stimapulse ai/i }).click();
  await expect(page.locator("#assistant-dialog")).toBeVisible();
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
  await page.getByRole("button", { name: "Review and calculate", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: "Review and calculate", exact: true })).toBeFocused();
  await page.getByLabel("Assessment name", { exact: true }).fill("Backup plan");
  await page.getByRole("button", { name: /your power needs/i }).click();
  await expect(electricity).toHaveValue("42");
  await page.getByRole("button", { name: /review and calculate/i }).first().click();
  await expect(page.getByLabel("Assessment name", { exact: true })).toHaveValue("Backup plan");
  await expect(page.getByRole("button", { name: "Calculate my system", exact: true })).toBeVisible();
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

for (const width of [320, 768]) {
  test(`workspace pages keep controls accessible at ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 800 });
    for (const route of ["/workspace", "/workspace/projects", "/workspace/plan", "/workspace/water", "/workspace/account", "/workspace/organization", "/workspace/support", "/workspace/equipment"]) {
      await page.goto(route);
      await expect(page).not.toHaveURL(/\/auth\/sign-in/);
      await expect(page.locator("#ws-main")).toBeVisible();
      const clipped = await page.locator("#ws-main").evaluate(main => Array.from(main.querySelectorAll("input,select,textarea,button,h1")).filter(element => {
        const r = element.getBoundingClientRect();
        // Controls inside intentional horizontal table scrollers remain reachable.
        let ancestor = element.parentElement;
        while (ancestor && ancestor !== main) {
          if (["auto", "scroll"].includes(getComputedStyle(ancestor).overflowX)) return false;
          ancestor = ancestor.parentElement;
        }
        return r.width > 0 && r.height > 0 && (r.left < -1 || r.right > window.innerWidth + 1);
      }).map(element => element.tagName));
      expect(clipped, route).toEqual([]);
    }
  });
}
