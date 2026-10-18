"use client";

import dynamic from "next/dynamic";
import { serializeSimulationSession, SIMULATION_SESSION_STORAGE_KEY } from "@/features/workspace/simulation-session";
import { tariffEvidencePreset } from "../tariff-evidence-preset";
import { SaveScenarioForm } from "./save-scenario-form";
import type { PlanStepperState } from "./use-plan-stepper";

const PreviewPanel = dynamic(() => import("./preview-panel").then((m) => m.PreviewPanel), { loading: () => <p role="status">Preparing your estimate…</p> });

/** Step 3 of the assessment: the estimate and saving the calculation. */
export function PlanReviewStep({ s }: { s: PlanStepperState }) {
  const { sites, scenarioId, regionalTariffs, surchargesEffectiveFrom, step, draft, selectedSiteId, assessmentName, setAssessmentName, setNameEdited, setPublishing, equipmentCatalog, catalog, draftKey } = s;
  return (
      <div className="calc-col calc-col-results" hidden={step !== 2}>
        <div className="calc-col-header">
          <div className="calc-col-title">
            <span className="calc-col-num">3</span>
            <h2 id="assessment-step-2" tabIndex={-1}>Review and calculate</h2>
          </div>
          <span className="calc-col-hint">Estimates, not a final quote</span>
        </div>
        <div className="calc-actions">
            <SaveScenarioForm
              disabled={!equipmentCatalog.ready}
              tariffPreset={tariffEvidencePreset(draft, regionalTariffs ?? [])}
              sites={sites}
              draft={draft}
              scenarioId={scenarioId}
              name={assessmentName}
              onNameChange={(name) => { setNameEdited(true); setAssessmentName(name); }}
              siteId={selectedSiteId}
              draftKey={draftKey}
              onPublishingChange={setPublishing}
              defaultEffectiveFrom={draft.countryCode === "KE" ? surchargesEffectiveFrom : undefined}
              estimate={step === 2 && equipmentCatalog.ready ? (
                <section className="assessment-estimate" aria-labelledby="assessment-estimate-title">
                  <h3 id="assessment-estimate-title">Your estimate</h3>
                  <PreviewPanel draft={draft} catalog={catalog} />
                </section>
              ) : null}
            />
            <button
              type="button"
              className="text-link"
              onClick={() => {
                try {
                  const now = Date.now();
                  window.sessionStorage.setItem(
                    SIMULATION_SESSION_STORAGE_KEY,
                    serializeSimulationSession(draft, now, 1),
                  );
                  window.open(`/workspace/simulate?country=${encodeURIComponent(draft.countryCode)}`, "_blank");
                } catch (err) {
                  console.error(err);
                }
              }}
            >
              Try a change without saving (opens a new tab)
            </button>
          </div>
      </div>
  );
}
