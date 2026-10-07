import { expect,it } from "vitest";
import { baseFixture } from "./engine/fixtures";
import { assertTariffEvidence } from "./decision-evidence";
const now=new Date('2026-10-05T12:00:00Z');
const fixture=()=>{const inputs=baseFixture();inputs.tariff.evidence={sourceUrl:'https://example.test/invoice',reviewedBy:'reviewer',reviewedAt:'2026-10-01',effectiveFrom:'2026-10-01',effectiveTo:'2026-10-31'};return inputs;};
it('requires sourced, current evidence without changing frozen input',()=>{
  const inputs=fixture(),before=structuredClone(inputs);expect(assertTariffEvidence(inputs,now).reviewedBy).toBe('reviewer');expect(inputs).toEqual(before);
  inputs.tariff.evidence!.effectiveTo=null;expect(assertTariffEvidence(inputs,now).effectiveTo).toBeNull();
  delete inputs.tariff.evidence;expect(()=>assertTariffEvidence(inputs,now)).toThrow();
});
it('rejects expired, future and stale reviews and mismatched currencies',()=>{
  for(const patch of [{effectiveTo:'2026-10-04'},{effectiveFrom:'2026-10-06'},{reviewedAt:'2026-10-06'},{reviewedAt:'2026-01-01'}]) {
    const inputs=fixture();Object.assign(inputs.tariff.evidence!,patch);expect(()=>assertTariffEvidence(inputs,now)).toThrow();
  }
  const inputs=fixture();inputs.financial.currency='USD';expect(()=>assertTariffEvidence(inputs,now)).toThrow('currencies');
});
