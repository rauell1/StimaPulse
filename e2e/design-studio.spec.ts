import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { authenticatedStorageState, requireAuth } from "./auth-state";

if (authenticatedStorageState) test.use({ storageState: authenticatedStorageState });
test.beforeEach(() => {
  const valid = Boolean(authenticatedStorageState && existsSync(authenticatedStorageState));
  if (requireAuth && !valid) throw new Error("Required workspace coverage needs authenticated E2E state.");
  test.skip(!valid, "No authenticated session storage state available.");
});

/** The five engineering stages: the footer's short name and the stage panel's label. */
const STAGES = [
  { footer: "Site & Demand", region: "1. Site & Demand" },
  { footer: "Solar Resource", region: "2. Solar Resource" },
  { footer: "System & Equipment", region: "3. System & Equipment" },
  { footer: "Tariffs & Quotation", region: "4. Tariffs & Quotation" },
  { footer: "Simulation & SLD", region: "5. Simulation & SLD" },
] as const;

async function expectStage(page: Page, position: number) {
  const stage = STAGES[position];
  await expect(page.locator(".studio-progress")).toContainText(`Stage ${position + 1} of ${STAGES.length} · ${stage.footer}`);
  await expect(page.getByRole("region", { name: stage.region })).toBeVisible();
  // The rail marks the same stage as current.
  await expect(page.getByRole("navigation", { name: "Studio stages" }).locator('[aria-current="step"]')).toHaveCount(1);
  await expect(page.getByRole("navigation", { name: "Studio stages" }).locator('[aria-current="step"] .studio-step-number')).toHaveText(String(position + 1));
  // Every stage must fit the screen: no control may stick out past the viewport.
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
  await expectStage(page, position + 1);
}

test("design studio walks the five stages from site to drawing exports", async ({ page }) => {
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
  // The Studio replaces the workspace rail with its own five stages.
  const rail = page.getByRole("navigation", { name: "Studio stages" });
  await expect(rail).toBeVisible();
  await expect(rail.locator(".studio-rail-stage-btn")).toHaveCount(STAGES.length);
  await expect(page.locator(".studio-header-actions").getByRole("button", { name: "Save as project" })).toBeVisible();
  const liveResult = page.getByRole("complementary", { name: "Live result" });

  // 1. Site & Demand: name it, pick the county, set the power use, outline a roof.
  await expectStage(page, 0);
  await expect(page.getByRole("heading", { name: "Site and power use" })).toBeVisible();
  await page.getByLabel("Project name").fill("E2E Kisumu clinic");
  await page.getByLabel("County").selectOption("kisumu");
  await page.getByLabel("How much power the site uses in a day (kWh)").fill("150");
  // Typing the power use is enough for the system to be sized without a click.
  await expect(liveResult.getByText("Recommended solar array")).toBeVisible();
  await page.getByText("Outline roof or land on satellite map").click();
  const frame = page.locator(".studio-map-frame");
  await frame.scrollIntoViewIfNeeded();
  const box = await frame.boundingBox();
  if (!box) throw new Error("The site map did not render.");
  // Stay in the top half of the map so nothing fixed to the screen takes the click.
  const cx = box.x + box.width / 2, top = box.y + box.height * 0.2, size = Math.min(box.width, box.height) * 0.2;
  for (const [x, y] of [[cx - size, top], [cx + size, top], [cx + size, top + size], [cx - size, top + size]]) await page.mouse.click(x, y);
  await expect(page.getByRole("region", { name: STAGES[0].region })).toContainText(/fits up to \d+ panels/);
  await next(page, 0);

  // 2. Solar Resource: the county record loads on its own, or the Kenya average is kept and said so.
  await expect(page.getByRole("heading", { name: "Sunshine" })).toBeVisible();
  await expect(page.getByRole("region", { name: STAGES[1].region })).toContainText(/Kisumu|Kenya average|Kenya national average/, { timeout: 30_000 });
  await next(page, 1);

  // 3. System & Equipment: a buildable system is suggested, with every model on automatic.
  await expect(page.getByRole("heading", { name: "System (automatic and override)" })).toBeVisible();
  await expect(page.getByLabel("Inverter model")).toContainText("Automatic");
  await expect(page.getByLabel("Solar panel model")).toContainText("Automatic");
  await next(page, 2);

  // 4. Tariffs & Quotation: make sure savings can be worked out, and the quotation is there.
  await expect(page.getByRole("heading", { name: "Prices and money" })).toBeVisible();
  const price = page.getByLabel("Electricity price (KES per kWh)");
  if (Number(await price.inputValue()) <= 0) await price.fill("28");
  await expect(page.getByRole("heading", { name: "Quotation and bill of materials" })).toBeVisible();
  await next(page, 3);

  // 5. Simulation & SLD: the year is simulated without a click, then the drawing exports.
  await expect(page.locator(".studio-sheet-status-pill")).toHaveText("Up to date", { timeout: 60_000 });
  await expect(liveResult.locator(".studio-verdict")).toBeVisible();
  await expect(liveResult.getByRole("img", { name: /Design score \d+ out of 100/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Simulation evidence and risk" })).toBeVisible();
  await page.getByRole("tab", { name: "Risk Tornado" }).click();
  await expect(page.getByRole("img", { name: /sensitivity tornado/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cable Sizing and Voltage Drop Schedule" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Single-line diagram and equipment list" })).toBeVisible();
  await expect(page.getByRole("img", { name: /checks,.*failing/ })).toBeVisible();
  const [svg] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download SVG" }).click()]);
  expect(svg.suggestedFilename()).toMatch(/-sld\.svg$/);
  const [pdf] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/-sld\.pdf$/);
  // The last stage ends the journey with a save, not another Next.
  await expect(page.locator(".studio-stage-footer").getByRole("button", { name: /^Next/ })).toHaveCount(0);
  await expect(page.locator(".studio-stage-footer").getByRole("button", { name: "Save & Finish Assessment" })).toBeVisible();

  // The live result stays beside every stage and offers the assistant for this design.
  await expect(liveResult.getByRole("heading", { name: "Live result" })).toBeVisible();
  await expect(liveResult.getByRole("button", { name: "Ask the AI" })).toBeVisible();

  // Jumping back through the rail keeps everything that was entered.
  await rail.getByRole("button", { name: /Site & Demand/ }).click();
  await expectStage(page, 0);
  await expect(page.getByLabel("Project name")).toHaveValue("E2E Kisumu clinic");
  await expect(page.getByLabel("County")).toHaveValue("kisumu");
  await expect(page.getByLabel("How much power the site uses in a day (kWh)")).toHaveValue("150");

  expect(errors).toEqual([]);
});
