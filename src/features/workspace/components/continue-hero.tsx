import Link from "next/link";
import { nextStepFor, presentNextStep } from "@/features/workspace/next-step";
import { optionLabel } from "@/features/workspace/option-label";

/**
 * Org-level "Next step" hero at the top of the workspace Home. When a
 * scenario exists it resolves the single most actionable next step from
 * the shared next-step resolver and shows exactly one primary action and
 * at most one secondary link. An in-flight calculation is a status with a
 * link to the option, never a button. Without a scenario it shows the
 * supplied fallback (for a new organization, the getting-started card), or
 * nothing.
 */
export function ContinueHero({
  scenario,
  fallback,
}: {
  scenario: {
    id: string;
    name: string;
    siteName: string;
    latestRun: { id: string; hasOutputs: boolean } | null;
    hasInFlightRun?: boolean;
  } | null;
  fallback?: { href: string; label: string; cta: string; text: string };
}) {
  if (scenario) {
    const view = presentNextStep(nextStepFor(scenario));
    return (
      <section className="continue-hero ws-card" aria-label="Next step">
        <div>
          <p className="eyebrow"><span /> Next step</p>
          <h2>{view.primary ? "Continue your project." : "Your results are on the way."}</h2>
          <p className="continue-hero-name">{optionLabel(scenario.siteName, scenario.name)}</p>
        </div>
        <div className="scenario-toolbar">
          {view.primary ? (
            <Link className="primary-button" href={view.primary.href}>{view.primary.label}</Link>
          ) : (
            <span className="ws-badge" role="status">{view.status}</span>
          )}
          {view.secondary && (
            <Link className="text-link" href={view.secondary.href}>{view.secondary.label}</Link>
          )}
        </div>
      </section>
    );
  }

  if (fallback) {
    return (
      <section className="continue-hero ws-card" aria-label="Next step">
        <div>
          <p className="eyebrow"><span /> Next step</p>
          <h2>{fallback.label}</h2>
          <p className="ws-muted">{fallback.text}</p>
        </div>
        <div className="scenario-toolbar">
          <Link className="primary-button" href={fallback.href}>{fallback.cta}</Link>
        </div>
      </section>
    );
  }

  return null;
}
