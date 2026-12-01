import { expect, test } from "@playwright/test";

test.describe("public launch experience", () => {
  test("homepage explains the institutional offer and primary actions", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /what would solar save your business/i })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /try the free calculator/i }).first()).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /start a design/i }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /from your bill to a clear solar plan/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /built for your kind of site/i })).toBeVisible();
  });

  test("primary navigation reaches the institutional solution page", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const navigation = page.getByRole("navigation", { name: "Primary navigation" });
    await Promise.all([
      page.waitForURL(/\/solutions$/),
      navigation.getByRole("link", { name: "Solutions" }).click(),
    ]);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/every business uses power differently/i);
  });

  // Regression: below 1000px the desktop link row is hidden. Before the
  // compact disclosure menu existed there was no replacement, so Solutions,
  // the explanatory pages and Sign in were unreachable on tablet and phone.
  test("every primary destination stays reachable at 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const navigation = page.getByRole("navigation", { name: "Primary navigation" });
    // The desktop link row is display:none at this width, so nothing in the
    // primary nav is reachable until the disclosure is opened.
    await expect(navigation.getByRole("link", { name: "How it works", exact: true })).toBeHidden();
    await navigation.getByLabel(/navigation menu/i).click();
    // Check inside the opened menu: the top bar keeps its own Sign in and
    // Free calculator links, so the same names appear twice at this width.
    const menu = navigation.locator(".nav-menu-panel");
    for (const label of ["KPLC Tariffs", "47 Counties", "Solutions", "How it works", "Open Source", "Free calculator", "Launch studio", "Talk to us", "Sign in"]) {
      await expect(menu.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    await Promise.all([
      page.waitForURL(/\/solutions$/),
      menu.getByRole("link", { name: "Solutions", exact: true }).click(),
    ]);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/every business uses power differently/i);
  });

  test("solutions navigation identifies the current section and reaches the school workflow", async ({ page }) => {
    await page.goto("/solutions");
    const navigation = page.getByRole("navigation", { name: "Primary navigation" });
    if ((page.viewportSize()?.width ?? 0) < 1000) {
      await navigation.getByLabel(/navigation menu/i).click();
    }
    await expect(navigation.getByRole("link", { name: "Solutions", exact: true }).first()).toHaveAttribute("aria-current", "page");
    await Promise.all([
      page.waitForURL(/\/solutions\/schools$/),
      page.getByRole("link", { name: "Planning support for schools" }).click(),
    ]);
    await expect(page).toHaveURL(/\/solutions\/schools$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/infrastructure decision clear/i);
  });

  test("school workflow makes the buyer evidence and professional boundary explicit", async ({ page }) => {
    await page.goto("/solutions/schools");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/infrastructure decision clear/i);
    await expect(page.getByRole("heading", { name: /decision pack built for review/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /questions that matter after installation/i })).toBeVisible();
    await expect(page.getByText(/site-specific engineering and delivery/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /request a school assessment/i }).first()).toBeVisible();
  });

  test("the site footer carries legal links and a copyright line", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("link", { name: "Cookie policy" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Privacy notice" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Terms of service" })).toBeVisible();
    await expect(footer.getByText(/©\s*\d{4}\s*StimaPulse/)).toBeVisible();
  });

  test("assessment request has a labeled email field and specific action", async ({ page }) => {
    await page.goto("/contact");
    await expect(page.getByRole("textbox", { name: "Work email", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send my question", exact: true })).toBeVisible();
  });

  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    test(`homepage has no horizontal overflow at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflow).toBe(false);
    });
  }

  test("skip link targets the main content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveAttribute("href", "#main-content");
  });
});
