import { describe, expect, it } from "vitest";
import { CATALOG_ADMIN_EMAILS, isCatalogAdmin } from "./catalog-admin";

describe("isCatalogAdmin", () => {
  const admin = CATALOG_ADMIN_EMAILS[0]!;

  it("admits an allowlisted address regardless of case or padding", () => {
    expect(isCatalogAdmin(admin)).toBe(true);
    expect(isCatalogAdmin(admin.toUpperCase())).toBe(true);
    expect(isCatalogAdmin(`  ${admin}  `)).toBe(true);
  });

  it("rejects everyone else", () => {
    expect(isCatalogAdmin("someone.else@example.com")).toBe(false);
    expect(isCatalogAdmin("")).toBe(false);
    expect(isCatalogAdmin(null)).toBe(false);
    expect(isCatalogAdmin(undefined)).toBe(false);
  });

  it("does not admit a lookalike that merely contains an allowlisted address", () => {
    expect(isCatalogAdmin(`${admin}.attacker.example`)).toBe(false);
    expect(isCatalogAdmin(`attacker+${admin}`)).toBe(false);
  });
});
