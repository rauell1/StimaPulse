import { expect, test } from "@playwright/test";

test.describe("unauthenticated redirect", () => {
  for (const route of [
    "/workspace",
    "/workspace/projects",
    "/workspace/plan",
    "/workspace/decisions",
  ]) {
    test(`${route} redirects to sign-in`, async ({ page }) => {
      await page.goto(route);
      await expect(page).toHaveURL(/\/auth\/sign-in/);
      await expect(page.getByLabel(/email/i)).toBeVisible();
    });
  }
});

test.describe("homepage", () => {
  test("renders the hero heading and no JS errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("has no horizontal overflow on desktop", async ({ page }) => {
    await page.goto("/");
    const { viewport, content } = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(content).toBeLessThanOrEqual(viewport + 1);
  });
});

test.describe("legal pages", () => {
  for (const [route, heading] of [
    ["/privacy", /privacy/i],
    ["/terms", /terms/i],
    ["/cookie-policy", /cookie/i],
  ] as const) {
    test(`${route} loads with a heading`, async ({ page }) => {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    });
  }
});

test.describe("institutional public pages", () => {
  for (const route of ["/solutions", "/solutions/schools", "/deliverables", "/how-it-works", "/methodology", "/trust", "/company", "/contact"]) {
    test(`${route} loads with one clear page heading`, async ({ page }) => {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    });
  }
});
