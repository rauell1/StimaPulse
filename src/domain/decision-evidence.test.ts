import { describe,expect,it } from "vitest";
import { baseFixture } from "./engine/fixtures";
import { assertTariffEvidence, reviewedInputs } from "./decision-evidence";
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
describe('paper bill evidence',()=>{
  const form=(fields:Record<string,string>)=>{const data=new FormData();data.set('tariffReviewed','on');data.set('tariffReviewedAt',new Date().toISOString().slice(0,10));data.set('tariffEffectiveFrom','2026-01-01');data.set('tariffEffectiveTo','');for(const [k,v] of Object.entries(fields))data.set(k,v);return data;};
  it('accepts a described bill without a web link',()=>{
    const result=reviewedInputs(baseFixture(),form({tariffSourceUrl:'',tariffSourceDescription:'  KPLC bill for September 2026, account ending 1234 '}),'member');
    expect(result.tariff.evidence?.sourceDescription).toBe('KPLC bill for September 2026, account ending 1234');
    expect(result.tariff.evidence?.sourceUrl).toBeUndefined();
  });
  it('still accepts a published link on its own',()=>{
    expect(reviewedInputs(baseFixture(),form({tariffSourceUrl:'https://example.test/tariff'}),'member').tariff.evidence?.sourceUrl).toBe('https://example.test/tariff');
  });
  it('requires a description or link, and rejects malformed links and long descriptions',()=>{
    expect(()=>reviewedInputs(baseFixture(),form({tariffSourceUrl:'',tariffSourceDescription:'   '}),'member')).toThrow();
    expect(()=>reviewedInputs(baseFixture(),form({tariffSourceUrl:'not a link',tariffSourceDescription:'KPLC bill'}),'member')).toThrow();
    expect(()=>reviewedInputs(baseFixture(),form({tariffSourceDescription:'x'.repeat(201)}),'member')).toThrow();
  });
  it('rejects stored evidence with no source at all',()=>{
    const inputs=fixture();delete inputs.tariff.evidence!.sourceUrl;expect(()=>assertTariffEvidence(inputs,now)).toThrow();
    inputs.tariff.evidence!.sourceDescription='KPLC bill for September 2026';expect(assertTariffEvidence(inputs,now).sourceDescription).toBe('KPLC bill for September 2026');
  });
});
