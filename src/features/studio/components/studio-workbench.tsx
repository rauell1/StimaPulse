"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge, KpiGrid, KpiTile } from "@/components/ui";
import { LogoMark } from "@/features/brand/logo";
import { formatCurrencyAmount } from "@/lib/format";
import type { SizingCatalog } from "@/domain/sizing";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import {
  STORAGE_KEY,
  useStudioDesign,
  type LoadedStudioProject,
  type StudioLayout,
} from "../use-studio-design";
import type { StudioPrefill } from "../prefill";
import { SaveProjectButton } from "./save-project-button";
import {
  SizingSheet,
  sheetTabToStep,
  stepToSheetTab,
  type SizingSheetTab,
} from "./sizing-sheet";

export type { LoadedStudioProject } from "../use-studio-design";

interface Props {
  initialDraft: PlanDraft;
  catalog: SizingCatalog;
  /** Shown at the top of the studio rail; the issuing organization of anything saved. */
  organizationName?: string;
  /** The customer the design is for, when started from their customer page. */
  customer?: { id: string; name: string } | null;
  /** When opened from an existing project option, pre-loads its data into the visual designer. */
  loadedProject?: LoadedStudioProject | null;
  /** When opened with an industry preset template ID (e.g. 'hospital-50kw'). */
  initialTemplateId?: string | null;
  /** When opened directly from a created project site. */
  initialSite?: { id: string; name: string; customer?: { id: string; name: string } | null } | null;
  /** Numbers carried in from a quick estimate; they start a fresh design. */
  prefill?: StudioPrefill | null;
  /** Initial view layout ('steps' or 'sheet') from URL query param. */
  initialLayout?: StudioLayout;
  /** Whether this workbench invocation is explicitly starting a clean new session. */
  isNewSession?: boolean;
  /** Preselected engineering architecture for new sessions. */
  initialArchitecture?: "grid-tied" | "hybrid" | "off-grid" | null;
  /** Preselected specialized mode for new sessions (e.g. 'water-pumping'). */
  initialMode?: string | null;
}

/** Unified 5-stage Engineering Workstation for Solar Sizing. */
export function StudioWorkbench({
  initialDraft,
  catalog,
  organizationName,
  customer = null,
  loadedProject = null,
  initialTemplateId = null,
  initialSite = null,
  prefill = null,
  initialLayout,
  isNewSession,
  initialArchitecture,
  initialMode,
}: Props) {
  const design = useStudioDesign({
    initialDraft,
    catalog,
    customer,
    loadedProject,
    initialTemplateId,
    initialSite,
    prefill,
    initialLayout,
    isNewSession,
    initialArchitecture,
    initialMode,
  });

  const {
    step,
    setStep,
    effectiveSiteId,
    effectiveCustomer,
    site,
    setSite,
    live,
    parameterStatus,
  } = design;

  const [sheetTab, setSheetTab] = useState<SizingSheetTab>(() => stepToSheetTab(step));

  const selectStage = (stageId: SizingSheetTab) => {
    setSheetTab(stageId);
    setStep(sheetTabToStep(stageId, step));
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const RAIL_STAGES = [
    {
      id: "site-demand" as const,
      letter: "1",
      label: "Site & Demand",
      panelId: "tab-panel-site-demand",
      status: parameterStatus.a.status,
      badge: parameterStatus.a.badge,
    },
    {
      id: "solar-resource" as const,
      letter: "2",
      label: "Solar Resource",
      panelId: "tab-panel-solar-resource",
      status: parameterStatus.b.status,
      badge: parameterStatus.b.badge,
    },
    {
      id: "system-design" as const,
      letter: "3",
      label: "System Design",
      panelId: "tab-panel-system-design",
      status: parameterStatus.c.status,
      badge: parameterStatus.c.badge,
    },
    {
      id: "tariffs-quotation" as const,
      letter: "4",
      label: "Tariffs & BoQ",
      panelId: "tab-panel-tariffs-quotation",
      status: (parameterStatus.d.status === "missing" || parameterStatus.e.status === "missing")
        ? "missing"
        : (parameterStatus.d.status === "check" || parameterStatus.e.status === "check")
          ? "check"
          : "ready",
      badge: `${parameterStatus.d.badge}`,
    },
    {
      id: "simulation-sld" as const,
      letter: "5",
      label: "Simulation & SLD",
      panelId: "tab-panel-simulation-sld",
      status: parameterStatus.g.status,
      badge: parameterStatus.g.badge,
    },
  ] as const;

  const currentStage = RAIL_STAGES.find((s) => s.id === sheetTab) ?? RAIL_STAGES[0];

  return (
    <div className="studio" data-layout="sheet">
      <nav className="studio-steps" aria-label="Studio stages">
        <div className="studio-rail-head">
          <Link className="studio-rail-brand" href="/workspace" aria-label="StimaPulse workspace overview">
            <span className="studio-rail-logo"><LogoMark size={22} stroke="#275D4A" /></span>
            <span><strong>StimaPulse</strong><small>Engineering Studio</small></span>
          </Link>
          {organizationName && (
            <span className="studio-rail-org" title="Active organization">
              {organizationName}
              {customer ? <small>For {customer.name}</small> : null}
            </span>
          )}
        </div>

        <div className="studio-rail-sheet-jumps">
          <span className="studio-rail-section-label">Steps</span>
          <ul>
            {RAIL_STAGES.map((s) => {
              const isCurrent = sheetTab === s.id;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    className="studio-rail-stage-btn"
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => selectStage(s.id)}
                  >
                    <span className="studio-step-number" data-status={s.status} aria-hidden="true">
                      {s.letter}
                    </span>
                    <span>
                      <strong>{s.label}</strong>
                      <small>{s.badge}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {parameterStatus.actionRequired && (
            <div className="studio-rail-action-required" role="status">
              <span className="studio-rail-action-badge">Action needed</span>
              <p>{parameterStatus.actionRequired}</p>
            </div>
          )}
        </div>

        <div className="studio-rail-foot">
          {loadedProject ? (
            <Link href={`/workspace/projects/${loadedProject.id}`}>Back to project</Link>
          ) : (
            <Link href="/workspace/projects">Projects</Link>
          )}
          <button type="button" className="studio-rail-reset" onClick={() => window.dispatchEvent(new Event("safari-ai-ask"))}>
            Ask StimaPulse AI
          </button>
          <Link href="/workspace">Exit studio</Link>
          <button
            type="button"
            className="studio-rail-reset"
            onClick={() => {
              if (!window.confirm("Start a new design? The design saved on this device is cleared.")) return;
              try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* storage blocked: nothing saved */ }
              window.location.reload();
            }}
          >
            Start over
          </button>
        </div>
      </nav>

      <section className="studio-stage" aria-labelledby="studio-stage-title">
        <header className="studio-stage-header">
          <div>
            <div className="studio-eyebrow-badges">
              <Badge variant="brand">{`Stage ${currentStage.letter} of 5 · ${currentStage.label}`}</Badge>
              {loadedProject ? <Badge variant="neutral">{loadedProject.name}</Badge> : null}
            </div>
            <h2 id="studio-stage-title">
              Solar Sizing Studio
            </h2>
          </div>
          <div className="studio-header-actions">
            <SaveProjectButton
              draft={live.draft}
              projectName={site.projectName}
              onNameChange={projectName => setSite(current => ({ ...current, projectName }))}
              disabledReason={live.error}
              customerId={effectiveCustomer?.id}
              existingScenarioId={loadedProject?.id}
              existingSiteId={effectiveSiteId}
            />
          </div>
        </header>

        {live.sizing && (
          <div className="studio-live-strip" aria-label="Live system summary">
            <KpiGrid>
              <KpiTile
                tone="brand"
                label="Solar array"
                value={`${live.sizing.pv.actualKwp.toFixed(1)} kWp`}
                detail={`${live.sizing.pv.panelCount} panels`}
              />
              <KpiTile
                tone="default"
                label="Inverter"
                value={`${live.sizing.inverter.acKw.toFixed(1)} kW`}
                detail={`${live.sizing.inverter.units} unit${live.sizing.inverter.units === 1 ? "" : "s"}`}
              />
              <KpiTile
                tone="default"
                label="Battery bank"
                value={live.sizing.battery.nameplateKwh > 0 ? `${live.sizing.battery.nameplateKwh.toFixed(1)} kWh` : "None"}
                detail={live.sizing.battery.nameplateKwh > 0 ? `${live.sizing.battery.usableKwh.toFixed(1)} kWh usable` : "Grid-tied"}
              />
              <KpiTile
                tone="dark"
                label="Est. turnkey cost"
                value={formatCurrencyAmount(Math.round(live.sizing.cost.total), live.sizing.cost.currency, "KE", 0)}
                detail="Equipment + BoS estimate"
              />
            </KpiGrid>
          </div>
        )}

        <SizingSheet
          design={design}
          catalog={catalog}
          loadedScenarioId={loadedProject?.id}
          activeTab={sheetTab}
          onTabChange={setSheetTab}
        />
      </section>
    </div>
  );
}
