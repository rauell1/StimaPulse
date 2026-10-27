"use client";

import { useEffect, useMemo, useState } from "react";
import { MONTH_NAMES } from "@/domain/solar-resource";
import type { SizingCatalog } from "@/domain/sizing";
import { resolveAutomaticDraft, type PlanDraft } from "@/features/workspace/plan-draft";
import { formatMoneyMinor } from "@/lib/format";
import { polygonAreaM2, ringCentroid, type LngLat } from "../geo";
import { LOAD_PRESETS, presetCurve } from "../load-presets";
import { runStudioSimulation, siteAreaCapacity, studioDraft, type StudioRun } from "../simulation";
import type { SldContext } from "../sld";
import { STUDIO_STEPS, type StudioLoad, type StudioSite, type StudioStepId } from "../types";
import { LoadProfileEditor, type EvSettings } from "./load-profile-editor";
import { DesignAssessmentCard } from "./design-assessment";
import { SensitivityTornado } from "./sensitivity-tornado";
import { SingleLineDiagram } from "./single-line-diagram";
import { SiteMap, KENYA_PLACES } from "./site-map";
import { Kpi, SolarResourceCard } from "./solar-resource-card";
import type { TenderScenario } from "./tender-panel";

interface Props {
  initialDraft: PlanDraft;
  catalog: SizingCatalog;
  scenarios: TenderScenario[];
  canTender: boolean;
}

const STORAGE_KEY = "stimapulse.studio.v1";
const commercial = LOAD_PRESETS.find(preset => preset.id === "commercial")!;

interface Saved { site: StudioSite; load: StudioLoad; ev: EvSettings; draft: PlanDraft; view: { center: LngLat; zoom: number } }

function readSaved(): Partial<Saved> | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as Partial<Saved> : null;
  } catch {
    return null;
  }
}

/** Seven-stage design workbench: site, demand, sunshine, design, finance, 8,760 h simulation, SLD and tender. */
export function StudioWorkbench({ initialDraft, catalog, scenarios, canTender }: Props) {
  const [step, setStep] = useState<StudioStepId>("project-setup");
  const [site, setSite] = useState<StudioSite>({ projectName: "", siteName: "", surface: "rooftop", ring: [] });
  const [view, setView] = useState<{ center: LngLat; zoom: number }>({ center: KENYA_PLACES[0].center, zoom: 16 });
  const [load, setLoad] = useState<StudioLoad>({ presetId: "commercial", kwByHour: presetCurve(commercial), growthPctPerYear: 3, designYears: 0 });
  const [ev, setEv] = useState<EvSettings>({ chargerCount: 0, chargerPowerKw: 7, daytimeFlexibleKwh: 0, eveningKwh: 0 });
  const [draft, setDraft] = useState<PlanDraft>(initialDraft);
  const [run, setRun] = useState<StudioRun | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [restored, setRestored] = useState(false);

  // Restore this browser's last Studio session once, then keep it saved.
  useEffect(() => {
    const saved = readSaved();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from browser storage */
    if (saved?.site) setSite(saved.site);
    if (saved?.load?.kwByHour?.length === 24) setLoad(saved.load);
    if (saved?.ev) setEv(saved.ev);
    if (saved?.draft) setDraft({ ...initialDraft, ...saved.draft });
    if (saved?.view) setView(saved.view);
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [initialDraft]);
  useEffect(() => {
    if (!restored) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ site, load, ev, draft, view } satisfies Saved)); } catch { /* storage unavailable */ }
  }, [restored, site, load, ev, draft, view]);

  const patchDraft = (patch: Partial<PlanDraft>) => setDraft(current => ({ ...current, ...patch }));
  const evDraft = useMemo(() => ({ ...draft, evChargerCount: ev.chargerCount, evChargerPowerKw: ev.chargerPowerKw, evDaytimeFlexibleKwh: ev.daytimeFlexibleKwh, evEveningKwh: ev.eveningKwh }), [draft, ev]);

  const panelWatts = catalog.panels.find(panel => panel.id === draft.selectedPanelId)?.watts ?? draft.panelWatts;
  const capacity = useMemo(() => siteAreaCapacity(site, panelWatts), [site, panelWatts]);
  const centroid = ringCentroid(site.ring);

  // Live sizing for the design step and the HUD, before the full simulation.
  const live = useMemo(() => {
    try {
      const folded = studioDraft(evDraft, site, load, catalog);
      return { draft: folded, sizing: resolveAutomaticDraft(folded, catalog).sizing, error: null };
    } catch (error) {
      return { draft: null, sizing: null, error: error instanceof Error ? error.message : "These inputs cannot be sized." };
    }
  }, [evDraft, site, load, catalog]);

  const runKey = JSON.stringify([evDraft, site, load]);
  const [runFor, setRunFor] = useState<string | null>(null);
  const stale = run !== null && runFor !== runKey;

  const simulate = () => {
    setRunning(true);
    setRunError(null);
    // Yield a frame so the busy state paints before the 8,760-hour loop.
    window.setTimeout(() => {
      try {
        if (!live.draft) throw new Error(live.error ?? "These inputs cannot be sized.");
        setRun(runStudioSimulation(live.draft, catalog, capacity));
        setRunFor(runKey);
      } catch (error) {
        setRunError(error instanceof Error ? error.message : "The simulation could not run.");
      } finally {
        setRunning(false);
      }
    }, 16);
  };

  const currency = run?.preview.financial.currency ?? "KES";
  const money = (minor: number) => formatMoneyMinor(minor, currency, 2, draft.countryCode);
  const index = STUDIO_STEPS.findIndex(item => item.id === step);
  const sldContext = useMemo<SldContext | null>(() => run ? {
    projectName: site.projectName,
    siteName: site.siteName,
    gridAvailable: run.inputs.grid.available,
    hasGenerator: Boolean(run.inputs.generator),
    peakLoadKw: Math.max(...run.inputs.loadKwByHour),
    essentialLoadKw: live.draft?.essentialLoadKw ?? draft.essentialLoadKw,
    issuedOn: new Date().toISOString().slice(0, 10),
    runsM: { pvString: draft.pvStringRunM, dcMain: draft.dcMainRunM, acOutput: draft.acRunM, battery: draft.batteryRunM },
  } : null, [run, site.projectName, site.siteName, live.draft, draft]);

  return (
    <div className="studio">
      <nav className="studio-steps" aria-label="Studio stages">
        <ol>
          {STUDIO_STEPS.map((item, position) => (
            <li key={item.id}>
              <button type="button" aria-current={item.id === step ? "step" : undefined} onClick={() => setStep(item.id)} data-done={position < index || undefined}>
                <span className="studio-step-number">{position + 1}</span>
                <span><strong>{item.label}</strong><small>{item.hint}</small></span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className="studio-stage" aria-labelledby="studio-stage-title">
        <header className="studio-stage-header">
          <p className="studio-eyebrow">Stage {index + 1} of {STUDIO_STEPS.length}</p>
          <h2 id="studio-stage-title">{STUDIO_STEPS[index].label}</h2>
        </header>

        {step === "project-setup" && (
          <div className="studio-stack">
            <div className="studio-field-grid">
              <label className="studio-field"><span>Project name</span><input value={site.projectName} maxLength={120} onChange={event => setSite({ ...site, projectName: event.target.value })} placeholder="Kisumu Health Centre solar" /></label>
              <label className="studio-field"><span>Site</span><input value={site.siteName} maxLength={120} onChange={event => setSite({ ...site, siteName: event.target.value })} placeholder="Kisumu County" /></label>
              <div className="studio-field">
                <span>Mounting surface</span>
                <div className="studio-segmented" role="group" aria-label="Mounting surface">
                  <button type="button" aria-pressed={site.surface === "rooftop"} onClick={() => setSite({ ...site, surface: "rooftop" })}>Rooftop</button>
                  <button type="button" aria-pressed={site.surface === "ground"} onClick={() => setSite({ ...site, surface: "ground" })}>Ground mount</button>
                </div>
              </div>
            </div>
            <SiteMap ring={site.ring} onRingChange={ring => setSite(current => ({ ...current, ring }))} center={view.center} zoom={view.zoom} onViewChange={(center, zoom) => setView({ center, zoom })} />
            <div className="studio-kpis">
              <Kpi label="Outlined area" value={site.ring.length >= 3 ? `${Math.round(polygonAreaM2(site.ring)).toLocaleString("en-KE")} m²` : "Click the map to outline"} />
              <Kpi label="Usable after setbacks" value={capacity ? `${Math.round(capacity.usableAreaM2).toLocaleString("en-KE")} m²` : "n/a"} />
              <Kpi label={`Modules (${panelWatts} W)`} value={capacity ? String(capacity.moduleCount) : "n/a"} />
              <Kpi label="Maximum solar capacity" value={capacity ? `${capacity.maxKwp.toFixed(1)} kWp` : "No limit set"} tone={capacity && capacity.maxKwp > 0 ? "good" : undefined} />
            </div>
            <p className="studio-note">
              {site.surface === "rooftop" ? "Rooftop estimate keeps 70% of the outline after fire-access setbacks, parapets and plant." : "Ground-mount estimate keeps 50% of the outline for row spacing and access tracks."} The limit caps the array the sizing engine may select. Confirm the layout on site.
            </p>
          </div>
        )}

        {step === "load-profile" && <LoadProfileEditor load={load} onLoadChange={setLoad} ev={ev} onEvChange={setEv} />}

        {step === "solar-resource" && <SolarResourceCard draft={draft} site={centroid} onDraftChange={patchDraft} />}

        {step === "system-design" && (
          <div className="studio-stack">
            <div className="studio-field-grid">
              <label className="studio-field"><span>Architecture</span>
                <select value={draft.architecture} onChange={event => patchDraft({ architecture: event.target.value as PlanDraft["architecture"] })}>
                  <option value="auto">Automatic</option><option value="hybrid">Hybrid (grid + battery)</option><option value="grid-tied">Grid-tied</option><option value="off-grid">Off-grid</option>
                </select>
              </label>
              <label className="studio-field"><span>Supply phase</span>
                <select value={draft.phase} onChange={event => patchDraft({ phase: event.target.value as PlanDraft["phase"] })}>
                  <option value="auto">Automatic</option><option value="1P">Single phase</option><option value="3P">Three phase</option>
                </select>
              </label>
              <NumberField label="DC/AC ratio" value={draft.dcAcRatio} min={0.8} max={2} step={0.05} onChange={dcAcRatio => patchDraft({ dcAcRatio })} />
              <NumberField label="Essential load (kW)" value={draft.essentialLoadKw} min={0} max={100_000} step={0.5} onChange={essentialLoadKw => patchDraft({ essentialLoadKw })} />
              <NumberField label="Backup hours" value={draft.backupHours} min={0} max={72} step={0.5} onChange={backupHours => patchDraft({ backupHours })} />
              <NumberField label="Battery depth of discharge (%)" value={draft.batteryDodPct} min={50} max={100} step={1} onChange={batteryDodPct => patchDraft({ batteryDodPct })} />
            </div>
            <div className="studio-field-grid">
              <label className="studio-check"><input type="checkbox" checked={draft.gridAvailable} onChange={event => patchDraft({ gridAvailable: event.target.checked })} /><span>Utility grid available</span></label>
              <label className="studio-check"><input type="checkbox" checked={draft.exportAllowed} onChange={event => patchDraft({ exportAllowed: event.target.checked })} /><span>Export to grid permitted</span></label>
              <label className="studio-check"><input type="checkbox" checked={draft.hasGenerator} onChange={event => patchDraft({ hasGenerator: event.target.checked })} /><span>Backup generator</span></label>
            </div>
            <fieldset className="studio-fieldset">
              <legend>Cable routes (one way, metres)</legend>
              <div className="studio-field-grid">
                <NumberField label="PV string" value={draft.pvStringRunM} min={1} max={500} step={1} onChange={pvStringRunM => patchDraft({ pvStringRunM })} />
                <NumberField label="DC main" value={draft.dcMainRunM} min={1} max={300} step={1} onChange={dcMainRunM => patchDraft({ dcMainRunM })} />
                <NumberField label="AC output" value={draft.acRunM} min={1} max={500} step={1} onChange={acRunM => patchDraft({ acRunM })} />
                <NumberField label="Battery" value={draft.batteryRunM} min={1} max={50} step={0.5} onChange={batteryRunM => patchDraft({ batteryRunM })} />
              </div>
            </fieldset>
            {live.sizing ? (
              <div className="studio-kpis">
                <Kpi label="Array" value={`${live.sizing.pv.panelCount} x ${live.sizing.pv.panel.watts} W = ${live.sizing.pv.actualKwp.toFixed(2)} kWp`} />
                <Kpi label="Inverter" value={`${live.sizing.inverter.units} x ${live.sizing.inverter.product.brand} ${live.sizing.inverter.product.model}`} />
                <Kpi label="Storage" value={live.sizing.battery.product ? `${live.sizing.battery.nameplateKwh.toFixed(1)} kWh ${live.sizing.battery.product.brand}` : "None"} />
                <Kpi label="Binding constraint" value={live.sizing.recommendations.find(item => item.title.endsWith("kWp PV array"))?.bindingConstraint ?? "Design target"} tone={capacity && live.sizing.pv.actualKwp >= capacity.maxKwp - 0.7 ? "warn" : undefined} />
              </div>
            ) : <p className="studio-error" role="alert">{live.error}</p>}
          </div>
        )}

        {step === "financial-model" && (
          <div className="studio-stack">
            <div className="studio-field-grid">
              <NumberField label="Off-peak tariff (KES/kWh)" value={draft.offPeakPriceMajor} min={0} max={1000} step={0.5} onChange={offPeakPriceMajor => patchDraft({ offPeakPriceMajor })} />
              <NumberField label="Peak tariff (KES/kWh)" value={draft.peakPriceMajor} min={0} max={1000} step={0.5} onChange={peakPriceMajor => patchDraft({ peakPriceMajor })} />
              <NumberField label="Peak starts (hour)" value={draft.peakStartHour} min={0} max={23} step={1} onChange={peakStartHour => patchDraft({ peakStartHour })} />
              <NumberField label="Peak ends (hour)" value={draft.peakEndHour} min={1} max={24} step={1} onChange={peakEndHour => patchDraft({ peakEndHour })} />
              {draft.exportAllowed && <NumberField label="Export credit (KES/kWh)" value={draft.exportPricePerKwhMajor ?? 0} min={0} max={1000} step={0.5} onChange={value => patchDraft({ exportPricePerKwhMajor: value })} />}
              {draft.hasGenerator && <NumberField label="Diesel price (KES/litre)" value={draft.fuelPricePerLMajor} min={0} max={1000} step={1} onChange={fuelPricePerLMajor => patchDraft({ fuelPricePerLMajor })} />}
            </div>
            <label className="studio-check"><input type="checkbox" checked={draft.autoCost} onChange={event => patchDraft({ autoCost: event.target.checked })} /><span>Use the catalog quotation as the investment (KES cost book)</span></label>
            <div className="studio-field-grid">
              {!draft.autoCost && <NumberField label="Investment (KES)" value={draft.capexMajor} min={0} max={1e10} step={1000} onChange={capexMajor => patchDraft({ capexMajor })} />}
              {!draft.autoCost && <NumberField label="Maintenance per year (KES)" value={draft.omPerYearMajor} min={0} max={1e9} step={1000} onChange={omPerYearMajor => patchDraft({ omPerYearMajor })} />}
              <NumberField label="Discount rate (%)" value={draft.discountRatePct} min={0} max={50} step={0.5} onChange={discountRatePct => patchDraft({ discountRatePct })} />
              <NumberField label="Analysis period (years)" value={draft.analysisYears} min={1} max={40} step={1} onChange={analysisYears => patchDraft({ analysisYears })} />
              <NumberField label="Tariff escalation (%/yr)" value={draft.escalationPct} min={-10} max={30} step={0.5} onChange={escalationPct => patchDraft({ escalationPct })} />
            </div>
            {draft.offPeakPriceMajor === 0 && <p className="studio-note">Enter the site&apos;s electricity price so savings and payback can be calculated.</p>}
          </div>
        )}

        {step === "simulation" && (
          <div className="studio-stack">
            <div className="studio-actions">
              <button type="button" className="studio-button" onClick={simulate} disabled={running || !live.draft}>
                {running ? "Simulating 8,760 hours..." : run ? "Re-run simulation" : "Run 8,760-hour simulation"}
              </button>
              {stale && <span className="studio-note" role="status">Inputs changed since the last run.</span>}
            </div>
            {(runError ?? (!live.draft ? live.error : null)) && <p className="studio-error" role="alert">{runError ?? live.error}</p>}
            {run && <SimulationResults run={run} money={money} />}
          </div>
        )}

        {step === "results" && (
          run && sldContext
            ? <SingleLineDiagram sizing={run.sizing} context={sldContext} scenarios={scenarios} canTender={canTender} />
            : <div className="studio-empty"><p>Run the simulation to generate the single-line diagram and bill of materials.</p><button type="button" className="studio-button" onClick={() => setStep("simulation")}>Go to simulation</button></div>
        )}

        <footer className="studio-stage-footer">
          <button type="button" className="studio-button-quiet" disabled={index === 0} onClick={() => setStep(STUDIO_STEPS[index - 1].id)}>Back</button>
          {index < STUDIO_STEPS.length - 1 && <button type="button" className="studio-button" onClick={() => setStep(STUDIO_STEPS[index + 1].id)}>Next: {STUDIO_STEPS[index + 1].label}</button>}
        </footer>
      </section>

      <div className="studio-hud" role="status" aria-live="polite">
        <HudItem label="Area limit" value={capacity ? `${capacity.maxKwp.toFixed(1)} kWp` : "none"} />
        <HudItem label="Demand" value={`${load.kwByHour.reduce((a, b) => a + b, 0).toFixed(0)} kWh/d`} />
        <HudItem label="PV" value={live.sizing ? `${live.sizing.pv.actualKwp.toFixed(1)} kWp` : "n/a"} />
        <HudItem label="Inverter" value={live.sizing ? `${live.sizing.inverter.acKw.toFixed(1)} kW` : "n/a"} />
        <HudItem label="Battery" value={live.sizing?.battery.product ? `${live.sizing.battery.nameplateKwh.toFixed(1)} kWh` : "none"} />
        <HudItem label="Renewable" value={run && run.annual.annual.renewableFrac !== null ? `${(run.annual.annual.renewableFrac * 100).toFixed(0)}%` : "run sim"} />
        <HudItem label="Design" value={run ? `${run.assessment.grade} ${run.assessment.score}/100` : "n/a"} />
        <HudItem label="Payback" value={run && run.preview.financial.simplePaybackYears !== null ? `${run.preview.financial.simplePaybackYears.toFixed(1)} yr` : "n/a"} />
        {stale && <HudItem label="Status" value="re-run needed" />}
      </div>
    </div>
  );
}

function SimulationResults({ run, money }: { run: StudioRun; money: (minor: number) => string }) {
  const { annual, months } = run.annual;
  const f = run.preview.financial;
  const max = Math.max(1, ...months.map(month => Math.max(month.solarKwh, month.loadKwh + month.evKwh)));
  const hours = run.preview.hours;
  const hourMax = Math.max(1, ...hours.map(hour => Math.max(hour.solarAcKw, hour.loadKw + hour.evKw)));
  return (
    <div className="studio-stack">
      <div className="studio-kpis">
        <Kpi label="Solar yield (year 1)" value={`${Math.round(annual.solarKwh).toLocaleString("en-KE")} kWh`} />
        <Kpi label="Specific yield" value={`${Math.round(annual.solarKwh / Math.max(run.sizing.pv.actualKwp, 1e-9)).toLocaleString("en-KE")} kWh/kWp`} />
        <Kpi label="Renewable share" value={annual.renewableFrac === null ? "n/a" : `${(annual.renewableFrac * 100).toFixed(1)}%`} tone="good" />
        <Kpi label="Self-consumption" value={annual.selfConsumptionFrac === null ? "n/a" : `${(annual.selfConsumptionFrac * 100).toFixed(1)}%`} />
        <Kpi label="Grid import" value={`${Math.round(annual.gridImportKwh).toLocaleString("en-KE")} kWh`} />
        <Kpi label="Unserved energy" value={`${annual.unservedKwh.toFixed(0)} kWh`} tone={annual.unservedKwh > 1 ? "bad" : undefined} />
        <Kpi label="Battery cycles" value={annual.equivalentBatteryCycles.toFixed(0)} />
        <Kpi label="First-year saving" value={money(f.savingsYear1Minor)} />
        <Kpi label="Simple payback" value={f.simplePaybackYears === null ? "Not within period" : `${f.simplePaybackYears.toFixed(1)} years`} />
        <Kpi label="Project IRR" value={f.irrFrac === null ? "n/a" : `${(f.irrFrac * 100).toFixed(1)}%`} />
        <Kpi label="NPV" value={money(f.npvMinor)} tone={f.npvMinor >= 0 ? "good" : "bad"} />
        <Kpi label="LCOE" value={f.lcoeMinorPerKwh === null ? "n/a" : `${money(f.lcoeMinorPerKwh)}/kWh`} />
      </div>
      <figure className="studio-chart">
        <svg viewBox="0 0 720 230" role="img" aria-label="Monthly solar generation against demand from the 8,760-hour simulation">
          {months.map((month, i) => {
            const solar = (month.solarKwh / max) * 170, demand = ((month.loadKwh + month.evKwh) / max) * 170;
            return (
              <g key={month.month}>
                <rect x={28 + i * 57} y={190 - solar} width={22} height={solar} rx={2} className="studio-solar-bar" />
                <rect x={52 + i * 57} y={190 - demand} width={22} height={demand} rx={2} className="studio-demand-bar" />
                <text x={51 + i * 57} y={208} textAnchor="middle" className="studio-axis">{MONTH_NAMES[i].slice(0, 3)}</text>
              </g>
            );
          })}
        </svg>
        <figcaption><span className="studio-swatch studio-swatch-solar" /> Solar AC <span className="studio-swatch studio-swatch-demand" /> Demand incl. EV, kWh per month, chronological 8,760-hour run ({run.annual.metadata.engineName} {run.annual.metadata.engineVersion}).</figcaption>
      </figure>
      <figure className="studio-chart">
        <svg viewBox="0 0 720 230" role="img" aria-label="Representative day dispatch: solar, demand, battery charge and grid import by hour">
          <polyline className="studio-line-solar" points={hours.map(hour => `${30 + hour.hour * 28},${190 - (hour.solarAcKw / hourMax) * 170}`).join(" ")} />
          <polyline className="studio-line-demand" points={hours.map(hour => `${30 + hour.hour * 28},${190 - ((hour.loadKw + hour.evKw) / hourMax) * 170}`).join(" ")} />
          <polyline className="studio-line-grid" points={hours.map(hour => `${30 + hour.hour * 28},${190 - (hour.gridImportKw / hourMax) * 170}`).join(" ")} />
          <polyline className="studio-line-soc" points={hours.map(hour => `${30 + hour.hour * 28},${190 - hour.socFrac * 170}`).join(" ")} />
          {[0, 6, 12, 18, 23].map(hour => <text key={hour} x={30 + hour * 28} y={208} textAnchor="middle" className="studio-axis">{String(hour).padStart(2, "0")}:00</text>)}
        </svg>
        <figcaption><span className="studio-swatch studio-swatch-solar" /> Solar <span className="studio-swatch studio-swatch-demand" /> Demand <span className="studio-swatch studio-swatch-grid" /> Grid import <span className="studio-swatch studio-swatch-soc" /> Battery charge (0 to 100%). Representative day for the selected month.</figcaption>
      </figure>
      <DesignAssessmentCard assessment={run.assessment} />
      <SensitivityTornado result={run.sensitivity} money={money} />
      {run.preview.warnings.length > 0 && (
        <ul className="studio-checks">
          {run.preview.warnings.map(warning => <li key={warning.code} data-status={warning.severity === "error" ? "fail" : warning.severity === "warning" ? "warn" : "pass"}><span className="studio-check-badge">{warning.severity}</span><div><small>{warning.message}</small></div></li>)}
        </ul>
      )}
    </div>
  );
}

function NumberField({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return (
    <label className="studio-field">
      <span>{label}</span>
      <input type="number" value={value} min={min} max={max} step={step} onChange={event => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next))); }} />
    </label>
  );
}

function HudItem({ label, value }: { label: string; value: string }) {
  return <div className="studio-hud-item"><span>{label}</span><strong>{value}</strong></div>;
}
