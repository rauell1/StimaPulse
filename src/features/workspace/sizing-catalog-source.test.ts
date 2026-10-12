import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";

const state = vi.hoisted(() => ({ row: {} as Record<string, unknown>, error: vi.fn() }));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: state.error, warn: vi.fn() } }));
vi.mock("@/db", () => ({ db: () => ({
  select: (fields: Record<string, unknown>) => {
    const query = {
      from: () => query, where: () => query, orderBy: () => query,
      limit: async () => [Object.fromEntries(Object.keys(fields).map(key => [key, state.row[key]]))],
    };
    return query;
  },
}) }));
import { loadSizingCatalog } from "./sizing-catalog-source";

beforeEach(() => {
  state.error.mockClear();
  state.row = { ...DEFAULT_SIZING_CATALOG, organizationId: "tenant-id",
    costBook: { ...DEFAULT_SIZING_CATALOG.costBook, mountingPerKwp: 12345 } };
});
it("serves stored prices without leaking database tenancy fields into the strict catalog contract", async () => {
  const catalog = await loadSizingCatalog("tenant-id");
  expect(catalog.costBook.mountingPerKwp).toBe(12345);
  expect(catalog.evChargers).toEqual(DEFAULT_SIZING_CATALOG.evChargers);
  expect(catalog).not.toHaveProperty("organizationId");
  expect(state.error).not.toHaveBeenCalled();
});
it("rejects invalid workspace prices without replacing private equipment with defaults", async () => {
  state.row.costBook = { ...DEFAULT_SIZING_CATALOG.costBook, mountingPerKwp: -1 };
  await expect(loadSizingCatalog("tenant-id")).rejects.toThrow("Workspace equipment catalog is unavailable");
  expect(state.error).toHaveBeenCalled();
});
