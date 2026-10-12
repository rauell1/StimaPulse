import { z } from "zod";
import { equipmentFields } from "./fields";
import type { EquipmentKind } from "./profiles";

export const extractionRequestSchema = z.object({ assetId: z.uuid(), kind: z.enum(["inverter", "battery", "panel"]), brand: z.string().trim().min(1).max(100), model: z.string().trim().min(1).max(200), nonConfidential: z.literal(true) });
export const extractionSchema = z.object({ suggestions: z.array(z.object({ key: z.string().max(80), value: z.string().max(200), unit: z.string().max(30), page: z.number().int().positive(), quote: z.string().min(1).max(1500) })).max(60), warnings: z.array(z.string().max(300)).max(20) });
export type EquipmentSuggestion = { key: string; label: string; value: string; page: number; quote: string };
export type EquipmentExtraction = { suggestions: EquipmentSuggestion[]; warnings: string[] };
const normalize = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
const identityIn = (text: string, identity: string) => {
  const escaped = normalize(identity).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`).test(normalize(text));
};
const fractions = new Set(["efficiencyFrac", "usableFraction", "roundTripEfficiencyFrac", "gammaFracPerC", "vocTemperatureCoeffFracPerC"]);
const integers = new Set(["mpptCount", "maxParallelUnits", "minModulesPerBank", "maxModulesPerBank", "maxBanks"]);
function factor(key: string, unit: string) {
  const u = normalize(unit).replace(/°/g, "");
  if (fractions.has(key)) return ["%", "%/c"].includes(u) ? .01 : ["fraction", "fraction/c", "1", "1/c"].includes(u) ? 1 : undefined;
  const expected = key.endsWith("Kw") ? "kw" : key.endsWith("Kwp") ? "kwp" : key === "watts" ? "w" : key.endsWith("Kwh") ? "kwh" : key.endsWith("V") ? "v" : key.endsWith("A") ? "a" : key === "maxContinuousC" ? "c" : "count";
  if (u === expected) return 1;
  if ((expected === "kw" && u === "w") || (expected === "kwp" && u === "wp") || (expected === "kwh" && u === "wh")) return .001;
  return undefined;
}
/** Evidence is checked against the indicated page before any suggestion reaches the editor. */
export function groundEquipmentExtraction(raw: unknown, kind: EquipmentKind, brand: string, model: string, pages: Array<{ num: number; text: string }>): EquipmentExtraction {
  const parsed = extractionSchema.parse(raw);
  const warnings = [...parsed.warnings];
  const candidates: EquipmentSuggestion[] = [];
  const duplicate = new Set(parsed.suggestions.filter((s, i, all) => all.findIndex(other => other.key === s.key) !== i).map(s => s.key));
  for (const suggestion of parsed.suggestions) {
    const field = equipmentFields[kind].find(field => field.key === suggestion.key);
    const page = pages.find(page => page.num === suggestion.page);
    // Prices, identity and BMS claims remain manual; a protocol name alone does not establish compatibility.
    if (!field || ["price", "bduPrice", "brand", "model", "supportedBmsProtocols", "bmsProtocol"].includes(suggestion.key)) continue;
    if (duplicate.has(suggestion.key) || !page || !normalize(page.text).includes(normalize(suggestion.quote)) || !identityIn(page.text, model) || !identityIn(pages.map(p => p.text).join(" "), brand)) {
      warnings.push(`${field.label}: withheld because the source or exact model could not be confirmed.`); continue;
    }
    let value = suggestion.value.trim();
    if (field.options || field.text) {
      if ((field.options && !field.options.includes(value)) || !normalize(suggestion.quote).includes(normalize(value))) { warnings.push(`${field.label}: enter manually; the stated value is not explicit in the source.`); continue; }
    } else {
      const n = Number(value.replace(/,/g, ""));
      const multiplier = factor(field.key, suggestion.unit);
      const numbers = suggestion.quote.match(/[-+]?\d[\d,]*(?:\.\d+)?/g) ?? [];
      if (!value || !Number.isFinite(n) || multiplier === undefined || !numbers.some(token => Number(token.replace(/,/g, "")) === n) || (suggestion.unit !== "count" && !normalize(suggestion.quote).includes(normalize(suggestion.unit)))) {
        warnings.push(`${field.label}: withheld because its value or units could not be confirmed.`); continue;
      }
      const converted = Number((n * multiplier).toPrecision(12));
      const coefficient = field.key === "gammaFracPerC" || field.key === "vocTemperatureCoeffFracPerC";
      if (coefficient ? converted < -.1 || converted > 0 : converted <= 0 || converted > (fractions.has(field.key) ? 1 : 1_000_000) || (integers.has(field.key) && !Number.isInteger(converted))) {
        warnings.push(`${field.label}: outside the supported range; enter manually.`); continue;
      }
      value = String(converted);
    }
    candidates.push({ key: field.key, label: field.label, value, page: suggestion.page, quote: suggestion.quote });
  }
  const rejected = new Set<string>();
  for (const [low, high] of [["mpptMinV", "mpptMaxV"], ["mpptMaxV", "maxDcVoltageV"], ["batteryVoltageMinV", "batteryVoltageMaxV"], ["minModulesPerBank", "maxModulesPerBank"], ["vmpV", "vocV"], ["impA", "iscA"], ["maxMpptInputCurrentA", "maxMpptShortCircuitCurrentA"]]) {
    const a = candidates.find(s => s.key === low), b = candidates.find(s => s.key === high);
    if (a && b && Number(a.value) > Number(b.value)) { rejected.add(low); rejected.add(high); warnings.push(`${a.label} and ${b.label}: inconsistent limits; enter manually.`); }
  }
  warnings.push("Review the exact model column and every value. A source quote does not prove the AI selected the correct rating. Prices and BMS compatibility require manual confirmation.");
  return { suggestions: candidates.filter(s => !rejected.has(s.key)), warnings: [...new Set(warnings)] };
}
