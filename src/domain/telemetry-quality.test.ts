import { expect, it } from "vitest";
import { reconcileTelemetry } from "./telemetry";
const timestamp = '2026-01-01T00:00:00Z';
const expected=[{timestamp,solarKw:10,loadKw:5,gridImportKw:1}];
const sample={siteId:'00000000-0000-4000-8000-000000000004',timestamp,intervalMinutes:60,source:'test',sourceDeviceId:'1',solarKw:null,loadKw:5,gridImportKw:2,gridExportKw:0,batteryKw:0,batterySocFrac:.5,generatorKw:0,evChargingKw:0,pumpKw:0,waterFlowM3H:0,quality:'measured'};
it('does not interpret absent solar as zero production',()=>{const r=reconcileTelemetry(expected,[sample]);expect(r.solarPerformanceRatio).toBeNull();expect(r.solarMatchedIntervals).toBe(0);expect(r.gridImportVarianceFrac).toBe(1);});
it('matches equivalent timezone timestamps',()=>expect(reconcileTelemetry(expected,[{...sample,timestamp:'2026-01-01T03:00:00+03:00'}]).matchedIntervals).toBe(1));
it('excludes stale values from energy ratios',()=>{const r=reconcileTelemetry(expected,[{...sample,quality:'stale',solarKw:0}]);expect(r.solarPerformanceRatio).toBeNull();expect(r.staleIntervals).toBe(1);});
it('rejects duplicate instants',()=>expect(()=>reconcileTelemetry(expected,[sample,sample])).toThrow(/Duplicate/));
