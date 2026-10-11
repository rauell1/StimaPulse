import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { normalizeOrganizationLogo, validateSavedLogo } from "./organization-logo";

describe("organization logo normalization", () => {
  it("preserves transparent pixels and fits PNGs within the stored logo size", async () => {
    const png = await sharp({ create: { width: 800, height: 400, channels: 4, background: { r: 0, g: 100, b: 50, alpha: 0.5 } } }).png().toBuffer();
    const saved = await normalizeOrganizationLogo(png, "image/png");
    const metadata = await sharp(Buffer.from(saved.split(",")[1], "base64")).metadata();
    expect(metadata.width).toBe(400); expect(metadata.height).toBe(200); expect(metadata.hasAlpha).toBe(true);
    expect(await validateSavedLogo(saved)).toBe(saved);
  });
  it("corrects JPEG orientation and removes original metadata", async () => {
    const jpeg = await sharp({ create: { width: 20, height: 40, channels: 3, background: "green" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const saved = await normalizeOrganizationLogo(jpeg, "image/jpeg");
    const metadata = await sharp(Buffer.from(saved.split(",")[1], "base64")).metadata();
    expect(metadata.format).toBe("png"); expect(metadata.width).toBe(40); expect(metadata.height).toBe(20);
    expect(metadata.exif).toBeUndefined();
  });
  it("rejects active, corrupt, oversized and forged retained images", async () => {
    await expect(normalizeOrganizationLogo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'), "image/png")).rejects.toThrow();
    await expect(normalizeOrganizationLogo(Buffer.from("not an image"), "image/png")).rejects.toThrow();
    await expect(normalizeOrganizationLogo(new Uint8Array(2 * 1024 * 1024 + 1), "image/png")).rejects.toThrow();
    await expect(validateSavedLogo("data:image/svg+xml;base64,PHN2Zy8+")).rejects.toThrow();
    const huge = await sharp({ create: { width: 2001, height: 2001, channels: 3, background: "white" } }).png().toBuffer();
    await expect(normalizeOrganizationLogo(huge, "image/png")).rejects.toThrow();
  });
});
