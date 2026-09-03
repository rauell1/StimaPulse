import { describe, expect, it } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "./sizing/catalog";
import { translateCatalog } from "./currency";

describe("translateCatalog", () => {
  it("translates monetary rates without changing tax and installation fractions", () => {
    const translated = translateCatalog(DEFAULT_SIZING_CATALOG, "USD", "US");

    expect(translated.costBook.currency).toBe("USD");
    expect(translated.costBook.region).toBe("US");
    expect(translated.costBook.vatFrac).toBe(DEFAULT_SIZING_CATALOG.costBook.vatFrac);
    expect(translated.costBook.installationFrac).toBe(DEFAULT_SIZING_CATALOG.costBook.installationFrac);
    expect(translated.costBook.mountingPerKwp).not.toBe(DEFAULT_SIZING_CATALOG.costBook.mountingPerKwp);
  });
});
