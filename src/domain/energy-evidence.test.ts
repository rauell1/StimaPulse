import { describe, expect, it } from "vitest";
import { parseMeasuredLoadCsv } from "./measured-load";
import { auditEngineeringAssumptions, compareReference, parseReferenceMonths } from "./reference-validation";
import { readCsv } from "./delimited-text";
describe("meter evidence",()=>{
 it("reads quoted decimal commas and phase measurements",()=>{const r=parseMeasuredLoadCsv('timestamp;watt;pf_a\n"1691061900";"1200,5";0,98\n1691062200;1500;0,97',{utcOffsetHours:3});expect(r.intervalMinutes).toBe(5);expect(r.peakKw).toBe(1.5);expect(r.electrical[0].average).toBeCloseTo(.975);});
 it("requires a site offset for Unix timestamps",()=>expect(()=>parseMeasuredLoadCsv('timestamp,watt\n1691061900,1000\n1691062200,1000')).toThrow(/offset/));
 it("uses counter differences and excludes resets",()=>{const r=parseMeasuredLoadCsv('timestamp,kwh\n2026-01-01T00:00:00Z,100\n2026-01-01T01:00:00Z,102\n2026-01-01T02:00:00Z,1\n2026-01-01T03:00:00Z,4');expect(r.totalKwh).toBe(5);expect(r.observedHours).toBe(2);expect(r.warnings.join()).toMatch(/decrease/);});
 it("does not fill gaps with energy",()=>{const r=parseMeasuredLoadCsv('timestamp,power_kw\n2026-01-01T00:00:00Z,1\n2026-01-01T01:00:00Z,1\n2026-01-01T03:00:00Z,1',{allowGaps:true});expect(r.totalKwh).toBe(3);expect(r.completenessFrac).toBe(.75);});
 it("rejects blank readings and duplicate timestamps",()=>{expect(()=>parseMeasuredLoadCsv('timestamp,power_kw\n2026-01-01T00:00:00Z,\n2026-01-01T01:00:00Z,1')).toThrow();expect(()=>parseMeasuredLoadCsv('timestamp,power_kw\n2026-01-01T00:00:00Z,1\n2026-01-01T00:00:00Z,1')).toThrow();});
 it("splits energy across hour boundaries",()=>{const r=parseMeasuredLoadCsv('timestamp,power_kw\n2026-01-01T00:45:00Z,4\n2026-01-01T01:15:00Z,2');expect(r.totalKwh).toBe(3);expect(r.hourlyKw[0]).toBe(4);expect(r.hourlyKw[1]).toBeCloseTo(8/3);});
 it("handles escaped quotes and rejects malformed rows",()=>{expect(readCsv('a,b\n"hello,""world""",2')[1][0]).toBe('hello,"world"');expect(()=>readCsv('a,b\n1')).toThrow();});
});
describe("reference validation",()=>{
 const csv=['month,solarKwh,loadKwh,gridImportKwh,gridExportKwh',...Array.from({length:12},(_,i)=>`${i+1},100,80,20,0`)].join('\n');
 it("requires 12 unique monthly records",()=>{expect(parseReferenceMonths(csv)).toHaveLength(12);expect(()=>parseReferenceMonths(csv.replace('12,100','11,100'))).toThrow();});
 it("reports differences without dividing by zero",()=>{const ref=parseReferenceMonths(csv);const rows=compareReference(ref as Parameters<typeof compareReference>[0],ref);expect(rows[0].deltaKwh).toBe(0);expect(rows[3].deltaPercent).toBeNull();});
 it("flags sample-style capacity and model inconsistencies",()=>{const warnings=auditEngineeringAssumptions({nominalKwh:51.2,usableKwh:42.5,minSocPercent:20,maxSocPercent:100,voltage:512,ampHours:100,chargeKw:51,dischargeKw:21,productionYear:10,financialYears:25,carbonYears:30,pvDegradationPercent:.4,financialDegradationPercent:0,carbonDegradationPercent:1,exportAllowed:false,exportKwh:14718,exportRate:28,exportEvidence:''});expect(warnings.length).toBe(6);});
});
