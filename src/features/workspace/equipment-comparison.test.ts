import { expect, it } from "vitest";
import { compareEquipmentOption } from "./equipment-comparison";
import { defaultDraft } from "./plan-draft";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";
it("uses one assumption set and catalog for both choices and leaves the draft untouched", () => {
  const draft = defaultDraft(), before = JSON.stringify(draft);
  const a = compareEquipmentOption(draft, DEFAULT_SIZING_CATALOG, {}), b = compareEquipmentOption(draft, DEFAULT_SIZING_CATALOG, {});
  expect(a.ok).toBe(true); expect(b.ok).toBe(true); if (a.ok && b.ok) { expect(b.inputs).toEqual(a.inputs); expect(b.outputs.dispatch).toEqual(a.outputs.dispatch); expect(b.outputs.financial).toEqual(a.outputs.financial); } expect(JSON.stringify(draft)).toBe(before);
  if (a.ok) expect(a.sizing.catalogVersion).toBe(DEFAULT_SIZING_CATALOG.version);
});
it("reports invalid exact selections rather than silently selecting another product", () => {
  const result = compareEquipmentOption(defaultDraft(), DEFAULT_SIZING_CATALOG, { selectedInverterId: 'missing-revision' }); expect(result.ok).toBe(false);
});
it("compares an external inverter while retaining load, solar resource and tariffs", () => {
  const draft = defaultDraft(), catalog = structuredClone(DEFAULT_SIZING_CATALOG);
  const original = compareEquipmentOption(draft, catalog, {});
  expect(original.ok).toBe(true); if (!original.ok) return;
  const external = { ...original.sizing.inverter.product, id: 'external-comparison', brand: 'DromPower', model: 'Equivalent fixture', price: original.sizing.inverter.product.price + 1000 };
  catalog.inverters.push(external);
  const alternative = compareEquipmentOption(draft, catalog, { selectedInverterId: external.id });
  expect(alternative.ok).toBe(true); if (!alternative.ok) return;
  expect(alternative.sizing.inverter.product.brand).toBe('DromPower'); expect(alternative.inputs.loadKwByHour).toEqual(original.inputs.loadKwByHour); expect(alternative.inputs.tariff).toEqual(original.inputs.tariff); expect(alternative.inputs.solarResource).toEqual(original.inputs.solarResource);
  expect(alternative.sizing.cost.total).toBeGreaterThan(original.sizing.cost.total);
});
