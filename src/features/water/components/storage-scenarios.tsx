"use client";

import { useMemo, useState } from "react";

interface ScenarioResult {
  label: string;
  tag: string;
  capex: number;
  annualElecCost: number;
  annualSavings: number;
  paybackYears: number | null;
  solarFraction: number;
  description: string;
}

function computeScenarios(
  flowM3H: number,
  tdhM: number,
  hoursPerDay: number,
  tariffKes: number,
  pvCostPerKw: number,
  batteryCapKwh: number,
  batteryCostPerKwh: number,
  tankM3: number,
  tankCostPerM3: number,
  pumpEfficiency: number,
  motorEfficiency: number,
): ScenarioResult[] {
  const Q = flowM3H / 3600; // m³/s
  const hydraulicKw = (1000 * 9.80665 * Q * tdhM) / 1000;
  const electricalKw = hydraulicKw / (pumpEfficiency * motorEfficiency);
  const dailyKwh = electricalKw * hoursPerDay;
  const annualKwh = dailyKwh * 365;

  // A. Grid pump
  const gridAnnualCost = (annualKwh * tariffKes) / 100; // KES/100 kWh → KES
  const gridCapex = 0;

  // B. Solar + pump (daytime only, no storage)
  // Size PV to cover pump load during day (assume 5 peak sun hours)
  const pvSizeKw = electricalKw * (hoursPerDay / 5);
  const pvCapex = pvSizeKw * pvCostPerKw;
  // Solar covers ~70% on average (remaining grid top-up)
  const solarFractionB = Math.min(hoursPerDay / 5, 1) * 0.85;
  const solarAnnualCost = gridAnnualCost * (1 - solarFractionB);
  const solarSavings = gridAnnualCost - solarAnnualCost;
  const solarPayback = solarSavings > 0 ? pvCapex / solarSavings : null;

  // C. Solar + battery + pump
  const battCapex = pvCapex + batteryCapKwh * batteryCostPerKwh;
  const solarFractionC = Math.min(0.95, solarFractionB + 0.12); // battery extends utilisation
  const battAnnualCost = gridAnnualCost * (1 - solarFractionC);
  const battSavings = gridAnnualCost - battAnnualCost;
  const battPayback = battSavings > 0 ? battCapex / battSavings : null;

  // D. Solar + larger water tank + daytime pumping
  // Tank stores water produced during daylight → no battery needed
  const dailyVolume = flowM3H * hoursPerDay;
  const requiredTankCapacity = Math.max(tankM3, dailyVolume * 1.2); // 20% buffer
  const tankCapex = pvCapex + requiredTankCapacity * tankCostPerM3;
  const solarFractionD = Math.min(0.90, solarFractionB + 0.05);
  const tankAnnualCost = gridAnnualCost * (1 - solarFractionD);
  const tankSavings = gridAnnualCost - tankAnnualCost;
  const tankPayback = tankSavings > 0 ? tankCapex / tankSavings : null;

  const fmt = (n: number) => Math.round(n).toLocaleString("en-KE");

  return [
    {
      label: "A - Grid pump",
      tag: "grid",
      capex: gridCapex,
      annualElecCost: Math.round(gridAnnualCost),
      annualSavings: 0,
      paybackYears: null,
      solarFraction: 0,
      description: `Baseline. Full grid dependence at KES ${fmt(gridAnnualCost)}/year.`,
    },
    {
      label: "B - Solar + pump",
      tag: "solar",
      capex: Math.round(pvCapex),
      annualElecCost: Math.round(solarAnnualCost),
      annualSavings: Math.round(solarSavings),
      paybackYears: solarPayback ? Math.round(solarPayback * 10) / 10 : null,
      solarFraction: Math.round(solarFractionB * 100),
      description: `${pvSizeKw.toFixed(1)} kW PV. Pump runs during daylight. ${Math.round(solarFractionB * 100)}% solar fraction.`,
    },
    {
      label: "C - Solar + battery + pump",
      tag: "battery",
      capex: Math.round(battCapex),
      annualElecCost: Math.round(battAnnualCost),
      annualSavings: Math.round(battSavings),
      paybackYears: battPayback ? Math.round(battPayback * 10) / 10 : null,
      solarFraction: Math.round(solarFractionC * 100),
      description: `${pvSizeKw.toFixed(1)} kW PV + ${batteryCapKwh} kWh battery. Pump can run at night. ${Math.round(solarFractionC * 100)}% solar fraction.`,
    },
    {
      label: "D - Solar + water tank",
      tag: "tank",
      capex: Math.round(tankCapex),
      annualElecCost: Math.round(tankAnnualCost),
      annualSavings: Math.round(tankSavings),
      paybackYears: tankPayback ? Math.round(tankPayback * 10) / 10 : null,
      solarFraction: Math.round(solarFractionD * 100),
      description: `${pvSizeKw.toFixed(1)} kW PV + ${requiredTankCapacity.toFixed(0)} m³ tank. Pump during daylight, water available around the clock.`,
    },
  ];
}

const KES = (n: number) => `KES ${Math.round(n).toLocaleString("en-KE")}`;

export function StorageScenarios({ flowM3H = 5, tdhM = 95, hoursPerDay = 8 }: {
  flowM3H?: number;
  tdhM?: number;
  hoursPerDay?: number;
}) {
  const [flow, setFlow] = useState(flowM3H);
  const [tdh, setTdh] = useState(tdhM);
  const [hours, setHours] = useState(hoursPerDay);
  const [tariff, setTariff] = useState(25); // KES/kWh
  const [pvCost, setPvCost] = useState(150000); // KES/kW installed
  const [battKwh, setBattKwh] = useState(10);
  const [battCost, setBattCost] = useState(35000); // KES/kWh
  const [tankM3, setTankM3] = useState(20);
  const [tankCost, setTankCost] = useState(12000); // KES/m³ installed

  const scenarios = useMemo(
    () => computeScenarios(flow, tdh, hours, tariff, pvCost, battKwh, battCost, tankM3, tankCost, 0.65, 0.92),
    [flow, tdh, hours, tariff, pvCost, battKwh, battCost, tankM3, tankCost],
  );

  const field = (label: string, value: number, set: (v: number) => void, step = 1, min = 0) => (
    <label>{label}<input type="number" min={min} step={step} value={value} onChange={(e) => set(Number(e.target.value))} /></label>
  );

  const bestPayback = scenarios
    .filter((s) => s.paybackYears !== null)
    .sort((a, b) => (a.paybackYears ?? 999) - (b.paybackYears ?? 999))[0];

  return (
    <div className="storage-scenarios">
      <details className="storage-scenarios-inputs">
        <summary>Adjust assumptions</summary>
        <div className="ws-form water-grid-form" style={{ marginTop: 12 }}>
          {field("Design flow (m³/h)", flow, setFlow, 0.1, 0.1)}
          {field("Total dynamic head (m)", tdh, setTdh, 0.5, 0)}
          {field("Pumping hours/day", hours, setHours, 0.5, 0)}
          {field("Grid tariff (KES/kWh)", tariff, setTariff, 0.5, 0)}
          {field("PV installed cost (KES/kW)", pvCost, setPvCost, 5000, 0)}
          {field("Battery size (kWh)", battKwh, setBattKwh, 1, 1)}
          {field("Battery cost (KES/kWh)", battCost, setBattCost, 1000, 0)}
          {field("Tank size (m³)", tankM3, setTankM3, 1, 1)}
          {field("Tank installed cost (KES/m³)", tankCost, setTankCost, 1000, 0)}
        </div>
      </details>

      <div className="scenario-grid">
        {scenarios.map((s) => (
          <div key={s.tag} className={`scenario-card scenario-${s.tag}${s === bestPayback ? " scenario-best" : ""}`}>
            {s === bestPayback && <span className="scenario-best-badge">Shortest payback</span>}
            <p className="scenario-label">{s.label}</p>
            <p className="scenario-desc">{s.description}</p>
            <dl className="scenario-kpis">
              <div><dt>CAPEX</dt><dd>{s.capex === 0 ? "-" : KES(s.capex)}</dd></div>
              <div><dt>Annual elec. cost</dt><dd>{KES(s.annualElecCost)}</dd></div>
              <div><dt>Annual savings vs grid</dt><dd>{s.annualSavings === 0 ? "-" : KES(s.annualSavings)}</dd></div>
              <div><dt>Simple payback</dt><dd>{s.paybackYears == null ? "-" : `${s.paybackYears} yr`}</dd></div>
              <div><dt>Solar fraction</dt><dd>{s.solarFraction}%</dd></div>
            </dl>
          </div>
        ))}
      </div>

      {bestPayback && (
        <p className="scenario-insight">
          <strong>Scenario {bestPayback.label.split("-")[0].trim()}</strong> offers the shortest payback at {bestPayback.paybackYears} years with a {bestPayback.solarFraction}% solar fraction.
          {bestPayback.tag === "tank"
            ? " Increasing water-storage capacity may be more economical than adding battery storage for this pumping load."
            : bestPayback.tag === "battery"
            ? " The battery option extends pump operation beyond daylight hours, improving flexibility at higher upfront cost."
            : " Daytime solar pumping without storage provides a useful baseline saving."}
        </p>
      )}
      <p className="report-note">Planning estimates only. Confirm CAPEX against supplier quotes, actual tariff schedules, and site-specific irradiance before a financial decision.</p>
    </div>
  );
}
