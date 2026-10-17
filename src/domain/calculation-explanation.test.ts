import { expect, it } from "vitest";
import { baseFixture } from "./engine/fixtures";
import { runPreview } from "./engine";
import { explainCalculation } from "./calculation-explanation";
it("explains shortages, clipping, curtailment and imports without modifying results", () => {
  const inputs = baseFixture(), outputs = runPreview(inputs);
  Object.assign(outputs.dispatch, { unservedKwhDay: 5, evUnservedKwhDay: 1, clippedKwhDay: 2, curtailedKwhDay: 3, gridImportKwhDay: 4 });
  const before = JSON.stringify({ inputs, outputs }), findings = explainCalculation(inputs, outputs);
  expect(findings.find(f => f.title === 'Some demand is unmet')?.severity).toBe('error');
  expect(findings.find(f => f.title === 'Grid energy is still required')?.action).toContain('do not identify an equipment fault');
  expect(findings.some(f => f.title === 'Inverter clipping is modelled')).toBe(true); expect(JSON.stringify({ inputs, outputs })).toBe(before);
});
it("surfaces unknown equipment and price evidence instead of certifying procurement", () => {
  const inputs = baseFixture(), outputs = runPreview(inputs); delete inputs.engineeringSizing; delete inputs.tariff.evidence;
  const titles = explainCalculation(inputs, outputs).map(f => f.title);
  expect(titles).toContain('Exact equipment is not captured'); expect(titles).toContain('Electricity prices need confirmation');
});
it("titles engine warnings in plain words, lists each limit once and groups unassessed equipment checks", () => {
  const inputs = baseFixture(), outputs = runPreview(inputs);
  Object.assign(outputs.dispatch, { curtailedKwhDay: 2 });
  outputs.warnings = [{ code: "curtailment-no-export", severity: "info", message: "2.0 kWh/day of solar is curtailed." }, { code: "high-reserve", severity: "info", message: "Reserve is high." }, { code: "future-check", severity: "info", message: "New." }];
  inputs.engineeringSizing = { ...inputs.engineeringSizing!, equipmentCompatibility: [{ status: "not-assessed", message: "Check A." }, { status: "not-assessed", message: "Check B." }, { status: "pass", message: "Fine." }] } as never;
  const findings = explainCalculation(inputs, outputs), titles = findings.map(f => f.title);
  expect(titles.filter(t => t === "Some solar energy cannot be used")).toHaveLength(1);
  expect(titles).toContain("Battery reserve is set high"); expect(titles).toContain("Future check");
  expect(titles.some(t => /^[a-z]+(-[a-z]+)+$/.test(t))).toBe(false);
  const equipment = findings.filter(f => f.title === "Equipment compatibility is not assessed");
  expect(equipment).toHaveLength(1); expect(equipment[0].evidence).toBe("Check A. Check B.");
});
