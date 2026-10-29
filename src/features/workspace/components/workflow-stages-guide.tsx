"use client";

import Link from "next/link";

interface WorkflowStagesGuideProps {
  scenarioId: string;
  hasDraft: boolean;
  hasAuthoritativeRun: boolean;
  hasEstimate: boolean;
  inFlight: boolean;
  proposalHref?: string | null;
  onCalculateClick?: () => void;
  canCalculate: boolean;
}

export function WorkflowStagesGuide({
  scenarioId,
  hasDraft,
  hasAuthoritativeRun,
  hasEstimate,
  inFlight,
  proposalHref,
  canCalculate,
}: WorkflowStagesGuideProps) {
  return (
    <section className="workflow-stages-card" aria-labelledby="workflow-guide-heading">
      <div className="workflow-stages-header">
        <div>
          <span className="workflow-stages-eyebrow">Two-Phase Solar Design</span>
          <h2 id="workflow-guide-heading" className="workflow-stages-title">
            From Visual Design to Bankable Proposal
          </h2>
        </div>
        <details className="workflow-why-details">
          <summary className="workflow-why-toggle text-link">Why two stages?</summary>
          <div className="workflow-why-callout" role="note">
            <strong>Understanding the two stages:</strong>
            <p>
              <strong>Stage 1 (Visual Design & Quick Quote)</strong> provides immediate preliminary sizing and catalog equipment pricing directly on the map.
            </p>
            <p>
              <strong>Stage 2 (Bankable Assessment)</strong> runs an authoritative 8,760-hour hourly engineering simulation across all 365 days of local weather, testing against official EPRA and KPLC gazetted tariffs to create an investment-grade proposal suitable for customer approval and bank financing.
            </p>
          </div>
        </details>
      </div>

      <div className="workflow-stages-grid">
        {/* Stage 1: Visual Design & Quick Quote */}
        <div className="workflow-stage-column" data-state={hasDraft ? "completed" : "pending"}>
          <div className="workflow-stage-top">
            <span className="workflow-stage-pill">Stage 1</span>
            <span className="workflow-stage-status">
              {hasDraft ? "Design Saved" : "Not Started"}
            </span>
          </div>

          <h3 className="workflow-stage-name">Visual Design & Quick Quote</h3>
          <p className="workflow-stage-desc">
            Roof layout, catalog equipment selection, and instant ballpark economics.
          </p>

          <ul className="workflow-stage-features">
            <li>Satellite roof polygon and setback drawing</li>
            <li>Direct catalog pricing (Jinko, Huawei, BYD)</li>
            <li>Single-line electrical diagram (IEC 60364-7-712)</li>
            <li>Instant CapEx and simple payback estimate</li>
          </ul>

          <div className="workflow-stage-action">
            <Link
              href={`/workspace/studio?project=${scenarioId}`}
              className="secondary-button"
            >
              Open in Studio
            </Link>
          </div>
        </div>

        {/* Stage 2: Bankable Engineering Assessment */}
        <div
          className="workflow-stage-column"
          data-state={hasAuthoritativeRun ? "completed" : inFlight ? "active" : "pending"}
        >
          <div className="workflow-stage-top">
            <span className="workflow-stage-pill">Stage 2</span>
            <span className="workflow-stage-status">
              {hasAuthoritativeRun
                ? "Bankable Proposal Ready"
                : inFlight
                ? "Calculating (2 min)..."
                : "Ready to Calculate"}
            </span>
          </div>

          <h3 className="workflow-stage-name">Bankable Assessment & Proposal</h3>
          <p className="workflow-stage-desc">
            Authoritative 8,760-hour simulation with verified EPRA/KPLC tariffs and formal deliverables.
          </p>

          <ul className="workflow-stage-features">
            <li>8,760-hour annual grid dispatch and battery simulation</li>
            <li>Gazetted KPLC Time-of-Use tariffs and fuel surcharges</li>
            <li>Executive client proposal with PDF and video exports</li>
            <li>Automated supplier RFQ for project procurement</li>
          </ul>

          <div className="workflow-stage-action">
            {hasAuthoritativeRun && proposalHref ? (
              <Link href={proposalHref} className="primary-button">
                Open Client Proposal
              </Link>
            ) : inFlight ? (
              <span className="ws-badge" style={{ padding: "8px 16px" }}>
                Calculating simulation...
              </span>
            ) : canCalculate ? (
              <a href="#calculate" className="primary-button">
                Calculate Bankable Results
              </a>
            ) : (
              <Link
                href={`/workspace/projects/${scenarioId}/assessment`}
                className="secondary-button"
              >
                Complete Assessment Inputs
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
