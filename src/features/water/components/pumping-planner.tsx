"use client";

import { useMemo, useState } from "react";
import { pumpEnergy, storageAutonomyHours, totalDynamicHeadM } from "@/domain/water-engineering";

export function PumpingPlanner({ defaultFlow, defaultMotorEff }: { defaultFlow?: number; defaultMotorEff?: number } = {}) {
  const [flow, setFlow] = useState(defaultFlow ?? 10);
  const [pwl, setPwl] = useState(60);
  const [elevation, setElevation] = useState(12);
  const [pressure, setPressure] = useState(15);
  const [friction, setFriction] = useState(8);
  const [hours, setHours] = useState(8);
  const [pumpEfficiency, setPumpEfficiency] = useState(70);
  const [motorEfficiency, setMotorEfficiency] = useState(defaultMotorEff ?? 90);
  const [tank, setTank] = useState(20);
  const result = useMemo(() => {
    try {
      const tdh = totalDynamicHeadM(pwl, elevation, pressure, friction);
      const energy = pumpEnergy({ flowM3H: flow, totalDynamicHeadM: tdh, pumpEfficiency: pumpEfficiency / 100, motorEfficiency: motorEfficiency / 100, operatingHoursPerDay: hours });
      const dailyVolume = flow * hours;
      return { tdh, dailyVolume, autonomy: storageAutonomyHours(tank, dailyVolume), ...energy, error: null };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Check the planning inputs." };
    }
  }, [elevation, flow, friction, hours, motorEfficiency, pressure, pumpEfficiency, pwl, tank]);

  const field = (label: string, value: number, set: (value: number) => void, max?: number) => <label>{label}<input type="number" min="0" max={max} step="0.1" value={value} onChange={(event) => set(Number(event.target.value))} /></label>;
  return (
    <div className="water-planner" style={{ display: "grid", gridTemplateColumns: "1fr", gap: "32px", marginTop: "24px" }}>
      <div className="ws-form water-grid-form" style={{ marginTop: 0 }}>
        {field("Design flow (m³/h)", flow, setFlow)}
        {field("Pumping water level (m)", pwl, setPwl)}
        {field("Discharge elevation (m)", elevation, setElevation)}
        {field("Required pressure head (m)", pressure, setPressure)}
        {field("Friction loss (m)", friction, setFriction)}
        {field("Operating hours/day", hours, setHours, 24)}
        {field("Pump efficiency (%)", pumpEfficiency, setPumpEfficiency, 100)}
        {field("Motor efficiency (%)", motorEfficiency, setMotorEfficiency, 100)}
        {field("Usable tank volume (m³)", tank, setTank)}
      </div>

      {"tdh" in result ? (
        <div style={{ background: "var(--ink)", color: "#fff", padding: "32px", borderRadius: "16px" }}>
          <h3 style={{ margin: "0 0 24px", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--acid)" }}>Engineering Outputs</h3>
          <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "24px", margin: 0 }}>
            <div><dt style={{ fontSize: "11px", color: "#9fb0aa", marginBottom: "6px" }}>Total dynamic head</dt><dd style={{ margin: 0, fontSize: "28px", fontWeight: 600, fontFamily: "var(--font-display)" }}>{result.tdh.toFixed(1)} m</dd></div>
            <div><dt style={{ fontSize: "11px", color: "#9fb0aa", marginBottom: "6px" }}>Electrical power</dt><dd style={{ margin: 0, fontSize: "28px", fontWeight: 600, fontFamily: "var(--font-display)" }}>{result.electricalPowerKw.toFixed(2)} kW</dd></div>
            <div><dt style={{ fontSize: "11px", color: "#9fb0aa", marginBottom: "6px" }}>Daily pump energy</dt><dd style={{ margin: 0, fontSize: "28px", fontWeight: 600, fontFamily: "var(--font-display)" }}>{result.dailyEnergyKwh.toFixed(1)} kWh</dd></div>
            <div><dt style={{ fontSize: "11px", color: "#9fb0aa", marginBottom: "6px" }}>Daily production</dt><dd style={{ margin: 0, fontSize: "28px", fontWeight: 600, fontFamily: "var(--font-display)" }}>{result.dailyVolume.toFixed(1)} m³</dd></div>
            <div><dt style={{ fontSize: "11px", color: "#9fb0aa", marginBottom: "6px" }}>Specific energy</dt><dd style={{ margin: 0, fontSize: "28px", fontWeight: 600, fontFamily: "var(--font-display)" }}>{result.specificEnergyKwhM3.toFixed(3)} kWh/m³</dd></div>
            <div><dt style={{ fontSize: "11px", color: "#9fb0aa", marginBottom: "6px" }}>Storage autonomy</dt><dd style={{ margin: 0, fontSize: "28px", fontWeight: 600, fontFamily: "var(--font-display)", color: "var(--acid)" }}>{result.autonomy?.toFixed(1) ?? "-"} h</dd></div>
          </dl>
        </div>
      ) : (
        <p className="auth-error">{result.error}</p>
      )}
      <p className="report-note" style={{ marginTop: "-16px" }}>Planning result only. Confirm the operating point against a manufacturer pump curve and field conditions before selection.</p>
    </div>
  );
}
