import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { authenticatedStorageState, requireAuth } from "./auth-state";

if (authenticatedStorageState) test.use({ storageState: authenticatedStorageState });
test.beforeEach(() => {
  const valid = Boolean(authenticatedStorageState && existsSync(authenticatedStorageState));
  if (requireAuth && !valid) throw new Error("Required workspace coverage needs authenticated E2E state.");
  test.skip(!valid, "No authenticated session storage state available.");
});

const STEPS = ["Your site", "Power use", "Sunshine", "Your system", "Prices", "Results", "Drawing and quotes"] as const;

async function expectStep(page: Page, position: number) {
  await expect(page.locator("#studio-stage-title")).toHaveText(STEPS[position]);
  await expect(page.locator(".studio-progress")).toContainText(`${position + 1} of ${STEPS.length}`);
  // Every step must fit the screen: no control may stick out past the viewport.
  const overflowing = await page.evaluate(() => {
    const width = window.innerWidth;
    const clipped = (element: Element) => {
      for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        if (getComputedStyle(parent).overflowX !== "visible") return true;
      }
      return false;
    };
    return [...document.querySelectorAll(".studio *")]
      .filter(element => { const box = element.getBoundingClientRect(); return box.width > 0 && box.right > width + 1 && !clipped(element); })
      .map(element => element.tagName.toLowerCase());
  });
  expect(overflowing).toEqual([]);
}

async function next(page: Page, position: number) {
  await page.locator(".studio-stage-footer").getByRole("button", { name: /^Next/ }).click();
  await expectStep(page, position + 1);
}

test("design studio walks the seven steps from site to drawing exports", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  // Start from a clean design, not one autosaved by an earlier run.
  await page.addInitScript(() => {
    try { if (!sessionStorage.getItem("studio-e2e")) { localStorage.clear(); sessionStorage.setItem("studio-e2e", "1"); } } catch { /* storage blocked */ }
  });

  const response = await page.goto("/workspace/studio");
  expect(response?.status()).toBe(200);
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
  await expect(page.getByRole("heading", { level: 1, name: "Design a solar system" })).toBeAttached();
  // The Studio replaces the workspace rail with its own seven steps.
  await expect(page.getByRole("navigation", { name: "Studio stages" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save as project" })).toBeVisible();

  // 1. Site: name it, pick the county, outline a roof on the map.
  await expectStep(page, 0);
  await page.getByLabel("Project name").fill("E2E Kisumu clinic");
  await page.getByLabel("County").selectOption("kisumu");
  const frame = page.locator(".studio-map-frame");
  await frame.scrollIntoViewIfNeeded();
  const box = await frame.boundingBox();
  if (!box) throw new Error("The site map did not render.");
  // Stay in the top half of the map so the fixed summary bar never takes the click.
  const cx = box.x + box.width / 2, top = box.y + box.height * 0.2, size = Math.min(box.width, box.height) * 0.2;
  for (const [x, y] of [[cx - size, top], [cx + size, top], [cx + size, top + size], [cx - size, top + size]]) await page.mouse.click(x, y);
  await expect(page.locator(".studio-answer")).toContainText("kW of solar");
  await next(page, 0);

  // 2. Power use: choose the EV depot archetype; the summary cards follow it.
  await page.getByRole("button", { name: /EV depot/ }).click();
  await expect(page.getByText("Peak demand")).toBeVisible();
  await expect(page.getByText("Power used per year")).toBeVisible();
  await next(page, 1);

  // 3. Sunshine: the county record loads on its own, or the Kenya average is kept and said so.
  await expect(page.locator(".studio-stage")).toContainText(/Kisumu|Kenya average|Kenya national average/, { timeout: 30_000 });
  await expect(page.getByText("Sunniest month")).toBeVisible();
  await next(page, 2);

  // 4. System: a buildable system is suggested.
  await expect(page.locator(".studio-answer")).toContainText("solar panels");
  await next(page, 3);

  // 5. Prices: make sure savings can be worked out.
  const price = page.getByLabel("Electricity price (KES per kWh)");
  if (Number(await price.inputValue()) <= 0) await price.fill("28");
  await next(page, 4);

  // 6. Results: the pre-run checklist, then the simulated year.
  await expect(page.getByRole("list", { name: "Ready to calculate" })).toBeVisible();
  await page.getByRole("button", { name: /Calculate results/ }).click();
  await expect(page.locator(".studio-verdict")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("img", { name: /Design score \d+ out of 100/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /sensitivity tornado/ })).toBeVisible();
  await next(page, 5);

  // 7. Drawing: the single-line diagram with both exports.
  await expect(page.getByRole("img", { name: /checks,.*failing/ })).toBeVisible();
  const [svg] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download SVG" }).click()]);
  expect(svg.suggestedFilename()).toMatch(/-sld\.svg$/);
  const [pdf] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/-sld\.pdf$/);

  // Switch to the one-page Sizing sheet and verify shared state, overrides and zero overflow.
  await page.getByRole("group", { name: "Studio view" }).getByRole("button", { name: "Sheet" }).click();
  await expect(page.locator("#studio-stage-title")).toHaveText("Sizing sheet");
  await expect(page.getByRole("heading", { name: "Site and power use" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "System (automatic and override)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Quotation and bill of materials" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Live result" })).toBeVisible();
  await expect(page.getByLabel("Project name")).toHaveValue("E2E Kisumu clinic");

  // Switch back to Steps view and confirm the step and values are preserved.
  await page.getByRole("group", { name: "Studio view" }).getByRole("button", { name: "Steps" }).click();
  await expectStep(page, 6);

  expect(errors).toEqual([]);
});
