import { expect, test } from "@playwright/test";

test.describe("public launch experience", () => {
  test("homepage explains the institutional offer and primary actions", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /plan the system/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /request an institutional assessment/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /open your workspace/i })).toBeVisible();
    await expect(page.getByText(/not a substitute for a licensed site survey/i)).toBeVisible();
  });

  test("primary navigation reaches the institutional solution page", async ({ page }) => {
    await page.goto("/");
    const navigation = page.getByRole("navigation", { name: "Primary navigation" });
    await Promise.all([
      page.waitForURL(/\/solutions$/),
      navigation.getByRole("link", { name: "Solutions" }).click(),
    ]);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/institutions/i);
  });

  test("assessment request has a labeled email field and specific action", async ({ page }) => {
    await page.goto("/contact");
    await expect(page.getByLabel(/email address/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /request assessment/i })).toBeVisible();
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
