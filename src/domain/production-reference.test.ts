import { expect,it } from "vitest";
import { baseFixture } from "./engine/fixtures";
import { annualizePreviewInputs } from "./annualize-preview";
import { runAnnualSimulation } from "./annual-engine";
it('matches an independently specified grid-only annual bill and discounted cashflow',()=>{
  const input=baseFixture();input.pv.dcKwp=0;input.battery.usableKwh=0;input.battery.maxChargeKw=0;input.battery.maxDischargeKw=0;
  input.grid={available:true,exportAllowed:false,outageHours:[]};input.ev.sessions=[];input.loadKwByHour=Array(24).fill(1);
  input.tariff.windows=[{startHour:0,endHour:24,pricePerKwhMinor:100}];input.tariff.demandChargePerKwMinor=200;
  input.financial={...input.financial,capexMinor:10000,omPerYearMinor:500,discountRateFrac:0.1,analysisYears:2,tariffEscalationFracPerYear:0,omEscalationFracPerYear:0,replacements:[]};
  const result=runAnnualSimulation(annualizePreviewInputs(input));
  // 1 kW continuously for 365 days = 8760 kWh; 100 minor/kWh; 1 kW monthly demand.
  const bill=8760*100+12*200;
  expect(result.annual.gridImportKwh).toBeCloseTo(8760,8);
  expect(result.annual.importEnergyCostMinor).toBeCloseTo(876000,8);
  expect(result.annual.demandChargeMinor).toBeCloseTo(2400,8);
  expect(result.annual.unservedKwh).toBe(0);
  expect(result.financial.lifecycleCostMinor).toBeCloseTo(10000+2*(bill+500),6);
  // Rounded to the nearest currency minor unit: analytical PV = 1535363.636...
  expect(result.financial.discountedLifecycleCostMinor).toBe(1535364);
});
