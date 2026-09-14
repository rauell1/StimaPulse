import { expect, test } from "@playwright/test";

test("manifest icons and share images resolve", async ({ request }) => {
  const response = await request.get("/site.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = await response.json() as { icons: { src: string }[] };
  for (const path of [...manifest.icons.map(icon => icon.src), "/og-image.png", "/logo.png"]) {
    const asset = await request.get(path);
    expect(asset.ok(), path).toBe(true);
    expect(asset.headers()["content-type"], path).toContain("image/");
  }
});

test("assessment form validates required fields and handles a successful API response", async ({ page }) => {
  // Exercise the UI contract without sending a real inquiry or email.
  let requests = 0;
  await page.route("**/api/contact", async route => {
    requests++;
    const body = route.request().postDataJSON();
    expect(body.email).toBe("site-check@example.test");
    expect(body.organizationName).toBe("Site verification");
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.goto("/contact");
  await page.getByRole("button", { name: "Request assessment", exact: true }).click();
  expect(requests).toBe(0);
  await page.getByLabel("Organization name", { exact: true }).fill("Site verification");
  await page.getByLabel("Work email", { exact: true }).fill("site-check@example.test");
  await page.getByLabel("Your role", { exact: true }).fill("Facilities manager");
  await page.getByLabel("Project location (Country/Region)", { exact: true }).fill("Nairobi, Kenya");
  await page.getByLabel("Project type", { exact: true }).selectOption("school_campus");
  await page.getByLabel("Current project stage", { exact: true }).selectOption("exploratory");
  await page.getByLabel("Main decision required", { exact: true }).fill("Compare solar and storage options.");
  await page.getByLabel("Do you have an existing RFQ or supplier quotation?", { exact: true }).selectOption("no");
  await page.getByRole("button", { name: "Request assessment", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  expect(requests).toBe(1);
});
