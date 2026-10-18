import type { BuildableSystem } from "@/domain/sizing";

function sentence(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function BatteryPerformanceSummary({ sizing }: { sizing: BuildableSystem }) {
  const performance = sizing.batteryPerformance;
  if (!performance || !sizing.battery.nameplateKwh) return null;
  return <section className="battery-performance" aria-label="Battery performance">
    <h4>Battery performance</h4>
    <dl className="sizing-grid">
      <div><dt>Continuous discharge power</dt><dd>{sizing.battery.maxPowerKw.toFixed(1)} kW</dd><small>{performance.powerSufficient ? "Essential load covered" : "Essential load exceeds available power"}</small></div>
      <div><dt>Backup duration</dt><dd>{sizing.battery.backupHoursAtEndOfLife?.toFixed(1) ?? "Not assessed"} hours</dd><small>{performance.autonomySufficient ? "Duration target covered" : "Duration target not met"}; at design end of life</small></div>
      <div><dt>Solar recharge</dt><dd>{performance.rechargeHours === null ? sentence(performance.rechargeStatus.replaceAll("-", " ")) : `${performance.rechargeHours.toFixed(1)} equivalent sun hours`}</dd><small>{performance.daytimeLoadKw === null ? "Add a daytime load to assess recharge" : `After ${performance.daytimeLoadKw} kW daytime load`}{performance.solarHours === null ? "" : `; ${performance.solarHours} sun hours available`}</small></div>
      <div><dt>Battery life assumption</dt><dd>{performance.serviceLifeYears === null ? "Not assessed" : `${performance.serviceLifeYears} years`}</dd><small>{performance.replacementYear === null ? "Enter product cycle and calendar assumptions" : `Suggested replacement in year ${performance.replacementYear}`}</small></div>
    </dl>
    <p className="sizing-note">Recharge is a screening estimate using 80% PV output, conversion losses and continuous power limits. Hourly simulation remains the basis for energy savings. Battery life is an assumption, not a warranty.</p>
  </section>;
}
