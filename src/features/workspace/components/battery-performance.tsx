import type { BuildableSystem } from "@/domain/sizing";

function sentence(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function BatteryPerformanceSummary({ sizing }: { sizing: BuildableSystem }) {
  const performance = sizing.batteryPerformance;
  if (!performance || !sizing.battery.nameplateKwh) return null;

  const issues: string[] = [];
  if (!performance.powerSufficient) {
    issues.push(`Continuous discharge power (${sizing.battery.maxPowerKw.toFixed(1)} kW) is insufficient for the essential load.`);
  }
  if (!performance.autonomySufficient) {
    const hours = sizing.battery.backupHoursAtEndOfLife !== null && sizing.battery.backupHoursAtEndOfLife !== undefined
      ? `${sizing.battery.backupHoursAtEndOfLife.toFixed(1)} hours`
      : "Not assessed";
    issues.push(`Backup duration target not met at design end of life (${hours} available).`);
  }
  if (["no-surplus", "insufficient"].includes(performance.rechargeStatus)) {
    issues.push("Solar remaining after daytime loads cannot refill the battery within available sun hours.");
  }

  const hasIssues = issues.length > 0;

  const metricsGrid = (
    <dl className="sizing-grid">
      <div>
        <dt>Continuous discharge power</dt>
        <dd>{sizing.battery.maxPowerKw.toFixed(1)} kW</dd>
        <small>{performance.powerSufficient ? "Essential load covered" : "Essential load exceeds available power"}</small>
      </div>
      <div>
        <dt>Backup duration</dt>
        <dd>{sizing.battery.backupHoursAtEndOfLife?.toFixed(1) ?? "Not assessed"} hours</dd>
        <small>{performance.autonomySufficient ? "Duration target covered" : "Duration target not met"}; at design end of life</small>
      </div>
      <div>
        <dt>Solar recharge</dt>
        <dd>
          {performance.rechargeHours === null
            ? sentence(performance.rechargeStatus.replaceAll("-", " "))
            : `${performance.rechargeHours.toFixed(1)} equivalent sun hours`}
        </dd>
        <small>
          {performance.daytimeLoadKw === null
            ? "Add a daytime load to assess recharge"
            : `After ${performance.daytimeLoadKw} kW daytime load`}
          {performance.solarHours === null ? "" : `; ${performance.solarHours} sun hours available`}
        </small>
      </div>
      <div>
        <dt>Battery life assumption</dt>
        <dd>{performance.serviceLifeYears === null ? "Not assessed" : `${performance.serviceLifeYears} years`}</dd>
        <small>
          {performance.replacementYear === null
            ? "Enter product cycle and calendar assumptions"
            : `Suggested replacement in year ${performance.replacementYear}`}
        </small>
      </div>
    </dl>
  );

  return (
    <section className="battery-performance" aria-label="Battery performance">
      <div className="battery-performance-header">
        <h4>Battery performance</h4>
        {!hasIssues && (
          <span className="battery-summary-badge is-pass">
            All criteria met
          </span>
        )}
        {hasIssues && (
          <span className="battery-summary-badge is-fail">
            {issues.length} {issues.length === 1 ? "issue requires" : "issues require"} review
          </span>
        )}
      </div>

      {hasIssues ? (
        <>
          <div className="battery-problems-banner" role="alert">
            <p className="battery-problems-title">
              <strong>Battery sizing review needed:</strong>
            </p>
            <ul className="battery-problems-list">
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
          {metricsGrid}
        </>
      ) : (
        <>
          <p className="battery-pass-summary">
            Continuous power ({sizing.battery.maxPowerKw.toFixed(1)} kW) and backup duration ({sizing.battery.backupHoursAtEndOfLife?.toFixed(1) ?? "0"} hours at end of life) satisfied.
          </p>
          <details className="simple-disclosure compact-disclosure">
            <summary>Show battery engineering metrics</summary>
            {metricsGrid}
          </details>
        </>
      )}

      <p className="sizing-note">
        Recharge is a screening estimate using 80% PV output, conversion losses and continuous power limits. Hourly simulation remains the basis for energy savings. Battery life is an assumption, not a warranty.
      </p>
    </section>
  );
}

