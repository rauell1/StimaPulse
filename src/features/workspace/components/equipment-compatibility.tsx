import type { BuildableSystem } from "@/domain/sizing";

export function EquipmentCompatibility({ sizing }: { sizing: BuildableSystem }) {
  const checks = sizing.equipmentCompatibility;
  if (!checks?.length) return null;

  const fails = checks.filter((check) => check.status === "fail");
  const passes = checks.filter((check) => check.status === "pass");
  const unassessed = checks.filter((check) => check.status === "not-assessed");

  const hasIssues = fails.length > 0;

  return (
    <section
      className="engineering-details engineering-details-spaced compatibility-panel"
      aria-label="Equipment compatibility checks"
    >
      <div className="compatibility-header">
        <h4>Equipment compatibility</h4>
        {!hasIssues && (
          <span className="compatibility-summary-badge is-pass">
            All checks passed
          </span>
        )}
        {hasIssues && (
          <span className="compatibility-summary-badge is-fail">
            {`${fails.length} ${fails.length === 1 ? "check requires" : "checks require"} review`}
          </span>
        )}
      </div>

      {hasIssues && (
        <div className="compatibility-problems-banner" role="alert">
          <p className="compatibility-problems-title">
            <strong>Action needed before purchase:</strong>
          </p>
          <ul className="compatibility-checks compatibility-fails-list">
            {fails.map((check) => (
              <li key={check.message}>
                <strong className="compatibility-status is-fail">
                  Review needed<span className="sr-only">:</span>
                </strong>
                <span>{check.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(passes.length > 0 || unassessed.length > 0) && (
        <details className="simple-disclosure compact-disclosure">
          <summary>
            {`${passes.length > 0 ? `${passes.length} check${passes.length === 1 ? "" : "s"} passed` : "Secondary checks"}${unassessed.length > 0 ? ` (${unassessed.length} unassessed)` : ""}`}
          </summary>
          {passes.length > 0 && (
            <ul className="compatibility-checks compatibility-passes-list">
              {passes.map((check) => (
                <li key={check.message}>
                  <strong className="compatibility-status is-pass">
                    Passed<span className="sr-only">:</span>
                  </strong>
                  <span>{check.message}</span>
                </li>
              ))}
            </ul>
          )}
          {unassessed.length > 0 && (
            <div className="compatibility-unassessed-group">
              <h5 className="compatibility-unassessed-title">
                Checks needing installer confirmation
              </h5>
              <ul className="compatibility-checks compatibility-unassessed-list">
                {unassessed.map((check) => (
                  <li key={check.message}>
                    <strong className="compatibility-status is-unassessed">
                      Not assessed<span className="sr-only">:</span>
                    </strong>
                    <span>{check.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </details>
      )}

      <p className="sizing-note">
        These checks use supplied ratings and the stated wiring assumptions. Confirm the exact device pair, firmware, wiring and protection settings with an installer.
      </p>
    </section>
  );
}

