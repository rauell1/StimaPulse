import { rfqLineSchema, type RfqLine } from "@/domain/procurement";
import type { BomLineItem, BuildableSystem } from "@/domain/sizing";

/**
 * Turns the sized bill of materials into supplier tender lines. Equipment
 * lines carry the ratings a bid must match (compared verbatim by
 * `normalizeQuote`), so a supplier offering a different model is flagged as
 * a deviation instead of silently accepted. Prices are never sent: the
 * tender asks suppliers to price the scope.
 */

export const RFQ_LINE_LIMIT = 120;

type RfqCategory = RfqLine["category"];

function equipmentLine(item: BomLineItem, sizing: BuildableSystem): { category: RfqCategory; specs: Record<string, string>; reference: string | null } {
  const { pv, inverter, battery, evCharger } = sizing;
  if (item.itemId === pv.panel.id) {
    return { category: "module", reference: `${pv.panel.brand} ${pv.panel.model}`, specs: { ratedPowerW: String(pv.panel.watts), vocV: String(pv.panel.vocV), iscA: String(pv.panel.iscA) } };
  }
  if (item.itemId === inverter.product.id) {
    return { category: "inverter", reference: `${inverter.product.brand} ${inverter.product.model}`, specs: { acRatingKw: String(inverter.product.ratedAcKw), phase: inverter.product.phase, architecture: inverter.product.architecture, mpptCount: String(inverter.product.mpptCount) } };
  }
  if (battery.product && item.itemId === battery.product.id) {
    const specs: Record<string, string> = { moduleKwh: String(battery.product.moduleKwh), moduleVoltageV: String(battery.product.moduleVoltageV) };
    if (battery.product.chemistry) specs.chemistry = battery.product.chemistry;
    if (battery.product.bmsProtocol) specs.bmsProtocol = battery.product.bmsProtocol;
    return { category: "battery", reference: `${battery.product.brand} ${battery.product.model}`, specs };
  }
  if (evCharger && item.itemId === evCharger.product.id) {
    return { category: "charger", reference: `${evCharger.product.brand} ${evCharger.product.model}`, specs: { ratedKw: String(evCharger.product.ratedKw), type: evCharger.product.type } };
  }
  return { category: "bos", reference: null, specs: { scope: item.specification } };
}

export function bomToRfqLines(sizing: BuildableSystem, options: { includeServices?: boolean } = {}): RfqLine[] {
  const lines: RfqLine[] = [];
  for (const [index, item] of sizing.bom.lineItems.entries()) {
    if (!(item.quantity > 0)) continue;
    if (item.category === "service" && !options.includeServices) continue;
    let category: RfqCategory;
    let requiredSpecifications: Record<string, string>;
    let approvedAlternatives: string[] = [];
    if (item.category === "equipment") {
      const mapped = equipmentLine(item, sizing);
      category = mapped.category;
      requiredSpecifications = mapped.specs;
      if (mapped.reference) approvedAlternatives = [`${mapped.reference} or approved equal meeting every listed rating`];
    } else if (item.category === "cable") {
      const size = /([\d.]+)\s*mm²/u.exec(item.specification)?.[1];
      category = "cable";
      requiredSpecifications = { conductor: "copper", ...(size ? { crossSectionMm2: size } : {}) };
    } else if (item.category === "service") {
      category = "service";
      requiredSpecifications = { scope: item.specification };
    } else {
      category = "bos";
      requiredSpecifications = { scope: item.specification };
    }
    lines.push(rfqLineSchema.parse({
      id: `L${String(index + 1).padStart(3, "0")}-${item.itemId}`.slice(0, 80),
      category,
      description: `${item.description}: ${item.specification}`.slice(0, 300),
      quantity: item.quantity,
      unit: item.unit,
      requiredSpecifications,
      approvedAlternatives,
    }));
  }
  if (lines.length > RFQ_LINE_LIMIT) throw new Error(`A tender can hold at most ${RFQ_LINE_LIMIT} lines.`);
  return lines;
}
