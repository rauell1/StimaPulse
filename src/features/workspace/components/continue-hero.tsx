import Link from "next/link";
import { nextStepFor } from "@/features/workspace/next-step";

/**
 * Org-level "Continue" hero shown at the top of the workspace home and the
 * projects page. When a scenario exists it resolves the single most
 * actionable next step (continue assessment / review recommendation /
 * calculation in progress) from the shared next-step resolver, so both
 * entry points always agree on what to resume. Without a scenario it shows
 * the supplied fallback next action, or nothing.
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
    const step = nextStepFor(scenario);
    return (
      <section className="continue-hero ws-card" aria-label="Continue where you left off">
        <div>
          <p className="eyebrow"><span /> Next step</p>
          <h2>Pick up where you left off.</h2>
          <p className="ws-muted">{scenario.siteName} · {scenario.name}</p>
        </div>
        <div className="scenario-toolbar">
          <Link className="primary-button" href={step.href}>{step.label}</Link>
          {step.kind === "review-recommendation" && (
            <Link className="secondary-button" href={step.proposal.href}>{step.proposal.label}</Link>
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
