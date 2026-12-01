import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { authenticatedStorageState, requireAuth } from "./auth-state";
import { WATER_PUMPING_AVAILABLE } from "../src/features/workspace/systems";

if (authenticatedStorageState) test.use({ storageState: authenticatedStorageState });
test.beforeEach(() => {
  const valid = Boolean(authenticatedStorageState && existsSync(authenticatedStorageState));
  if (requireAuth && !valid) throw new Error("Required workspace coverage needs authenticated E2E state.");
  test.skip(!valid, "No authenticated session storage state available.");
});

for (const [route, heading] of [
  ["/workspace/decisions", "Costs and tools"],
  ...(WATER_PUMPING_AVAILABLE ? [["/workspace/water", "Plan borehole pumping"] as const] : []),
  ["/workspace/account", "Your account"],
  ["/workspace/projects/compare", "Compare options"],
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

// The assessment wizard and the scenario sandbox were folded into the Studio:
// their old addresses keep working by sending people there.
for (const route of ["/workspace/plan", "/workspace/simulate"]) {
  test(`${route} opens the Studio`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/workspace\/studio/);
    await expect(page.getByRole("heading", { name: "Solar Sizing Studio", exact: true })).toBeVisible();
  });
}

if (!WATER_PUMPING_AVAILABLE) {
  test("hidden Water and pumping pages send people to their projects", async ({ page }) => {
    await page.goto("/workspace/water");
    await expect(page).toHaveURL(/\/workspace\/projects/);
  });
}

test("authenticated planning and report surfaces remain navigable", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
  await page.goto("/workspace/studio");
  await expect(page.getByRole("heading", { name: "Solar Sizing Studio", exact: true })).toBeVisible();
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
    await expect(navigation.getByRole("link", { name: /^customers/i })).toBeVisible();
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
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("button", { name: /ask stimapulse ai/i }).click();
  await expect(page.locator("#assistant-dialog")).toBeVisible();
});

test("plan page loads scenario form with labeled controls", async ({ page }) => {
  await page.goto("/workspace/plan");
  await expect(page).not.toHaveURL(/sign-in/);
  // The plan surface has some kind of input or form control
  const controls = page.locator("input, select, textarea").first();
  await expect(controls).toBeVisible();
});

test("Studio stages move between engineering steps", async ({ page }) => {
  await page.goto("/workspace/studio");
  const stages = page.getByRole("navigation", { name: "Studio stages" });
  const resource = stages.getByRole("button", { name: /solar resource/i });
  await resource.click();
  await expect(resource).toHaveAttribute("aria-current", "step");
  await expect(page.locator(".studio-progress")).toContainText("Stage 2 of 5");
  const design = stages.getByRole("button", { name: /system design/i });
  await design.click();
  await expect(design).toHaveAttribute("aria-current", "step");
  await expect(resource).not.toHaveAttribute("aria-current", "step");
});

test("overview page renders without JS errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/workspace");
  // The workspace keeps background requests running, so "networkidle" never
  // settles. Wait for the page to load and its main area to render instead.
  await page.waitForLoadState("load");
  await expect(page.locator("#ws-main")).toBeVisible();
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
    for (const route of ["/workspace", "/workspace/projects", "/workspace/studio", ...(WATER_PUMPING_AVAILABLE ? ["/workspace/water"] : []), "/workspace/account", "/workspace/organization", "/workspace/support", "/workspace/equipment"]) {
      await page.goto(route);
      await expect(page).not.toHaveURL(/\/auth\/sign-in/);
      await expect(page.locator("#ws-main")).toBeVisible();
      const clipped = await page.locator("#ws-main").evaluate(main => Array.from(main.querySelectorAll("input,select,textarea,button,h1")).filter(element => {
        const r = element.getBoundingClientRect();
        // Controls in a closed disclosure are hidden; Chromium still lays them out.
        if (element.closest("details:not([open])") && !element.closest("summary")) return false;
        // Controls inside intentional horizontal table scrollers remain reachable.
        let ancestor = element.parentElement;
        while (ancestor && ancestor !== main) {
          if (["auto", "scroll"].includes(getComputedStyle(ancestor).overflowX)) return false;
          ancestor = ancestor.parentElement;
        }
        return r.width > 0 && r.height > 0 && (r.left < -1 || r.right > window.innerWidth + 1);
      }).map(element => {
        // Name each control so a failure says which one to fix.
        const label = element.getAttribute("aria-label") || element.getAttribute("placeholder") || element.textContent?.trim().slice(0, 40) || "";
        const r = element.getBoundingClientRect();
        return `${element.tagName}.${element.className || "-"} "${label}" ${Math.round(r.left)}..${Math.round(r.right)}`;
      }));
      // Describe the widest container around the first clipped control so a
      // failure points at the element that is wider than the screen.
      const chain = clipped.length === 0 ? "" : await page.locator("#ws-main").evaluate(main => {
        const first = Array.from(main.querySelectorAll("input,select,textarea,button")).find(element => element.getBoundingClientRect().right > window.innerWidth + 1);
        const parts: string[] = [];
        for (let node = first?.parentElement; node && node !== main.parentElement; node = node.parentElement) {
          const r = node.getBoundingClientRect();
          parts.push(`${node.tagName.toLowerCase()}.${String(node.className).split(" ").filter(Boolean).slice(0, 2).join(".")} ${Math.round(r.width)}px`);
        }
        return parts.join(" < ");
      });
      expect(clipped, `${route} ${chain}`).toEqual([]);
    }
  });
}
