import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("PWA Specification and Assets", () => {
  const publicDir = join(process.cwd(), "public");

  it("provides a valid, compliant site.webmanifest", () => {
    const manifestPath = join(publicDir, "site.webmanifest");
    expect(existsSync(manifestPath)).toBe(true);

    const raw = readFileSync(manifestPath, "utf-8");
    const manifest = JSON.parse(raw);

    expect(manifest.name).toContain("SafariCharge");
    expect(manifest.short_name).toBe("SafariCharge");
    expect(manifest.start_url).toBe("/workspace");
    expect(manifest.display).toBe("standalone");
    expect(manifest.orientation).toBe("portrait-primary");
    expect(manifest.theme_color).toBe("#13241F");
    expect(manifest.background_color).toBe("#F5F4ED");

    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);

    const iconSizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
    expect(iconSizes).toContain("192x192");
    expect(iconSizes).toContain("512x512");

    expect(Array.isArray(manifest.shortcuts)).toBe(true);
    const shortcutNames = manifest.shortcuts.map((s: { name: string }) => s.name);
    expect(shortcutNames).toContain("New Project");
    expect(shortcutNames).toContain("Run Simulation");
  });

  it("provides the offline HTML fallback page", () => {
    const offlinePath = join(publicDir, "offline.html");
    expect(existsSync(offlinePath)).toBe(true);

    const content = readFileSync(offlinePath, "utf-8");
    expect(content).toContain("Offline Mode");
    expect(content).toContain("SafariCharge");
    expect(content).toContain("Retry Connection");
  });

  it("provides the service worker with precaching and routing", () => {
    const swPath = join(publicDir, "sw.js");
    expect(existsSync(swPath)).toBe(true);

    const content = readFileSync(swPath, "utf-8");
    expect(content).toContain("CACHE_VERSION");
    expect(content).toContain("/offline.html");
    expect(content).toContain("/site.webmanifest");
    expect(content).toContain("caches.match");
    expect(content).toContain("sync-pending-simulations");
  });

  it("ensures all referenced PWA icon assets exist on disk", () => {
    const manifestPath = join(publicDir, "site.webmanifest");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

    for (const icon of manifest.icons) {
      const relativePath = icon.src.startsWith("/") ? icon.src.slice(1) : icon.src;
      const fullPath = join(publicDir, relativePath);
      expect(existsSync(fullPath)).toBe(true);
    }
  });
});
