import { describe, expect, it } from "vitest";
import { e2eMigrationUrl } from "./e2e-database";
const production = "postgresql://test:password@ep-production.region.neon.tech/neondb";
describe("E2E migration isolation", () => {
  it("rejects missing configuration and production aliases", () => {
    expect(() => e2eMigrationUrl(undefined, production)).toThrow();
    expect(() => e2eMigrationUrl(production, undefined)).toThrow();
    expect(() => e2eMigrationUrl(production, production)).toThrow(/separate/);
    expect(() => e2eMigrationUrl(production.replace("ep-production.", "ep-production-pooler."), production)).toThrow(/separate/);
  });
  it("uses the direct connection of an isolated endpoint", () => {
    const target = production.replace("ep-production", "ep-e2e-pooler");
    expect(new URL(e2eMigrationUrl(target, production)).hostname).toBe("ep-e2e.region.neon.tech");
    expect(() => e2eMigrationUrl("https://example.com", production)).toThrow();
  });
});
