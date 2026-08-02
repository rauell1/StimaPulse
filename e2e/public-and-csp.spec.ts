import { expect, test } from "@playwright/test";

test("sign-in renders and hydrates under the nonce CSP", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto("/auth/sign-in");
  expect(response?.status()).toBe(200);
  const policy = response?.headers()["content-security-policy"] ?? "";
  expect(policy).toContain("script-src 'self' 'nonce-");
  expect(policy.match(/script-src[^;]+/)?.[0]).not.toContain("unsafe-inline");
  await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  await expect(page.getByLabel(/email/i)).toBeEditable();
  expect(errors).toEqual([]);
});

test("readiness endpoint remains reachable", async ({ request }) => {
  const response = await request.get("/api/ready");
  expect([200, 503]).toContain(response.status());
  expect(response.headers()["content-type"]).toContain("application/json");
});
