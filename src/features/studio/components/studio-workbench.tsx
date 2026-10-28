"use client";

import { useEffect, useMemo, useState } from "react";
import { MONTH_NAMES } from "@/domain/solar-resource";
import type { SizingCatalog } from "@/domain/sizing";
import { resolveAutomaticDraft, type PlanDraft } from "@/features/workspace/plan-draft";
import { investmentVerdict, assessmentSummary, sensitivitySummary } from "@/domain/plain-language";
import { formatCurrencyAmount, formatMoneyMinor } from "@/lib/format";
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
  // Whole shillings read more easily; cents only matter for prices per kWh.
  const money = (minor: number) => Math.abs(minor) >= 100_000 ? formatCurrencyAmount(Math.round(minor / 100), currency, draft.countryCode, 0) : formatMoneyMinor(minor, currency, 2, draft.countryCode);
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
          <p className="studio-eyebrow">Step {index + 1} of {STUDIO_STEPS.length}</p>
          <h2 id="studio-stage-title">{STUDIO_STEPS[index].label}</h2>
          <p className="studio-intro">{STUDIO_STEPS[index].intro}</p>
        </header>

        {step === "project-setup" && (
          <div className="studio-stack">
            <div className="studio-field-grid">
              <label className="studio-field"><span>Project name</span><input value={site.projectName} maxLength={120} onChange={event => setSite({ ...site, projectName: event.target.value })} placeholder="Kisumu Health Centre solar" /></label>
              <label className="studio-field"><span>Location</span><input value={site.siteName} maxLength={120} onChange={event => setSite({ ...site, siteName: event.target.value })} placeholder="Kisumu County" /></label>
              <div className="studio-field">
                <span>Panels go on</span>
                <div className="studio-segmented" role="group" aria-label="Panels go on">
                  <button type="button" aria-pressed={site.surface === "rooftop"} onClick={() => setSite({ ...site, surface: "rooftop" })}>A roof</button>
                  <button type="button" aria-pressed={site.surface === "ground"} onClick={() => setSite({ ...site, surface: "ground" })}>The ground</button>
                </div>
              </div>
            </div>
            <SiteMap ring={site.ring} onRingChange={ring => setSite(current => ({ ...current, ring }))} center={view.center} zoom={view.zoom} onViewChange={(center, zoom) => setView({ center, zoom })} />
            <p className="studio-answer" aria-live="polite">
              {capacity
                ? <>This {site.surface === "rooftop" ? "roof" : "land"} fits about <strong>{capacity.moduleCount} panels</strong>, so up to <strong>{capacity.maxKwp.toFixed(1)} kW of solar</strong>.</>
                : "No area drawn yet. You can skip this step; the system will then be sized from power use alone."}
            </p>
            {capacity && (
              <details className="studio-details">
                <summary>How we worked this out</summary>
                <div className="studio-kpis">
                  <Kpi label="Area drawn" value={`${Math.round(polygonAreaM2(site.ring)).toLocaleString("en-KE")} m²`} />
                  <Kpi label="Usable area" value={`${Math.round(capacity.usableAreaM2).toLocaleString("en-KE")} m²`} />
                  <Kpi label={`Panels (${panelWatts} W each)`} value={String(capacity.moduleCount)} />
                  <Kpi label="Most solar that fits" value={`${capacity.maxKwp.toFixed(1)} kWp`} />
                </div>
                <p className="studio-note">{site.surface === "rooftop" ? "We use 70% of a roof, leaving space for fire-access paths, edges and equipment." : "We use 50% of open land, leaving space between rows and for access tracks."} Confirm the layout on site.</p>
              </details>
            )}
          </div>
        )}

        {step === "load-profile" && <LoadProfileEditor load={load} onLoadChange={setLoad} ev={ev} onEvChange={setEv} />}

        {step === "solar-resource" && <SolarResourceCard draft={draft} site={centroid} onDraftChange={patchDraft} />}

        {step === "system-design" && (
          <div className="studio-stack">
            {live.sizing ? (
              <p className="studio-answer">
                We suggest <strong>{live.sizing.pv.panelCount} solar panels ({live.sizing.pv.actualKwp.toFixed(1)} kW)</strong>, a <strong>{live.sizing.inverter.acKw.toFixed(0)} kW inverter</strong>
                {live.sizing.battery.product ? <> and a <strong>{live.sizing.battery.nameplateKwh.toFixed(1)} kWh battery</strong></> : " and no battery"}.
                {" "}Estimated cost <strong>{formatCurrencyAmount(live.sizing.cost.total, live.sizing.cost.currency, "KE", 0)}</strong> including VAT.
                {capacity && live.sizing.pv.actualKwp >= capacity.maxKwp - 0.7 ? " The number of panels is limited by the area you drew." : ""}
              </p>
            ) : <p className="studio-error" role="alert">{live.error}</p>}
            <div className="studio-field-grid">
              <label className="studio-check"><input type="checkbox" checked={draft.gridAvailable} onChange={event => patchDraft({ gridAvailable: event.target.checked })} /><span>Grid power is available</span></label>
              <label className="studio-check"><input type="checkbox" checked={draft.exportAllowed} onChange={event => patchDraft({ exportAllowed: event.target.checked })} /><span>Extra solar can be sold to the grid</span></label>
              <label className="studio-check"><input type="checkbox" checked={draft.hasGenerator} onChange={event => patchDraft({ hasGenerator: event.target.checked })} /><span>The site has a backup generator</span></label>
            </div>
            <div className="studio-field-grid">
              <NumberField label="Hours of backup power needed" value={draft.backupHours} min={0} max={72} step={0.5} onChange={backupHours => patchDraft({ backupHours })} />
              <NumberField label="Power to keep on in a blackout (kW)" value={draft.essentialLoadKw} min={0} max={100_000} step={0.5} onChange={essentialLoadKw => patchDraft({ essentialLoadKw })} />
            </div>
            <details className="studio-details">
              <summary>Engineering settings and equipment models</summary>
              <div className="studio-stack studio-details-body">
                {live.sizing && (
                  <div className="studio-kpis">
                    <Kpi label="Panels" value={`${live.sizing.pv.panelCount} x ${live.sizing.pv.panel.brand} ${live.sizing.pv.panel.watts} W`} />
                    <Kpi label="Inverter" value={`${live.sizing.inverter.units} x ${live.sizing.inverter.product.brand} ${live.sizing.inverter.product.model}`} />
                    <Kpi label="Battery" value={live.sizing.battery.product ? `${live.sizing.battery.modules} x ${live.sizing.battery.product.brand} ${live.sizing.battery.product.model}` : "None"} />
                    <Kpi label="What limits the solar size" value={live.sizing.recommendations.find(item => item.title.endsWith("kWp PV array"))?.bindingConstraint ?? "Design target"} />
                  </div>
                )}
                <div className="studio-field-grid">
                  <label className="studio-field"><span>System type</span>
                    <select value={draft.architecture} onChange={event => patchDraft({ architecture: event.target.value as PlanDraft["architecture"] })}>
                      <option value="auto">Choose for me</option><option value="hybrid">Hybrid (grid and battery)</option><option value="grid-tied">Grid-tied (no battery)</option><option value="off-grid">Off-grid</option>
                    </select>
                  </label>
                  <label className="studio-field"><span>Supply phase</span>
                    <select value={draft.phase} onChange={event => patchDraft({ phase: event.target.value as PlanDraft["phase"] })}>
                      <option value="auto">Choose for me</option><option value="1P">Single phase</option><option value="3P">Three phase</option>
                    </select>
                  </label>
                  <NumberField label="Panels compared with inverter (DC/AC ratio)" value={draft.dcAcRatio} min={0.8} max={2} step={0.05} onChange={dcAcRatio => patchDraft({ dcAcRatio })} />
                  <NumberField label="Battery depth of discharge (%)" value={draft.batteryDodPct} min={50} max={100} step={1} onChange={batteryDodPct => patchDraft({ batteryDodPct })} />
                </div>
                <fieldset className="studio-fieldset">
                  <legend>Cable lengths, one way (metres)</legend>
                  <div className="studio-field-grid">
                    <NumberField label="Panels to combiner" value={draft.pvStringRunM} min={1} max={500} step={1} onChange={pvStringRunM => patchDraft({ pvStringRunM })} />
                    <NumberField label="Combiner to inverter" value={draft.dcMainRunM} min={1} max={300} step={1} onChange={dcMainRunM => patchDraft({ dcMainRunM })} />
                    <NumberField label="Inverter to main board" value={draft.acRunM} min={1} max={500} step={1} onChange={acRunM => patchDraft({ acRunM })} />
                    <NumberField label="Battery to inverter" value={draft.batteryRunM} min={1} max={50} step={0.5} onChange={batteryRunM => patchDraft({ batteryRunM })} />
                  </div>
                </fieldset>
              </div>
            </details>
          </div>
        )}

        {step === "financial-model" && (
          <div className="studio-stack">
            <div className="studio-field-grid">
              <NumberField label="Electricity price (KES per kWh)" value={draft.offPeakPriceMajor} min={0} max={1000} step={0.5} onChange={offPeakPriceMajor => patchDraft({ offPeakPriceMajor, peakPriceMajor: Math.max(draft.peakPriceMajor, offPeakPriceMajor) })} />
              <NumberField label="Evening peak price (KES per kWh)" value={draft.peakPriceMajor} min={0} max={1000} step={0.5} onChange={peakPriceMajor => patchDraft({ peakPriceMajor })} />
              {draft.hasGenerator && <NumberField label="Diesel price (KES per litre)" value={draft.fuelPricePerLMajor} min={0} max={1000} step={1} onChange={fuelPricePerLMajor => patchDraft({ fuelPricePerLMajor })} />}
              {draft.exportAllowed && <NumberField label="Paid for power sold (KES per kWh)" value={draft.exportPricePerKwhMajor ?? 0} min={0} max={1000} step={0.5} onChange={value => patchDraft({ exportPricePerKwhMajor: value })} />}
            </div>
            {draft.offPeakPriceMajor === 0 && <p className="studio-note">Take the price per kWh from the latest electricity bill. Without it we cannot work out savings.</p>}
            <details className="studio-details">
              <summary>Cost and finance settings</summary>
              <div className="studio-stack studio-details-body">
                <label className="studio-check"><input type="checkbox" checked={draft.autoCost} onChange={event => patchDraft({ autoCost: event.target.checked })} /><span>Use our estimated cost for the equipment and installation</span></label>
                <div className="studio-field-grid">
                  {!draft.autoCost && <NumberField label="Total cost (KES)" value={draft.capexMajor} min={0} max={1e10} step={1000} onChange={capexMajor => patchDraft({ capexMajor })} />}
                  {!draft.autoCost && <NumberField label="Maintenance per year (KES)" value={draft.omPerYearMajor} min={0} max={1e9} step={1000} onChange={omPerYearMajor => patchDraft({ omPerYearMajor })} />}
                  <NumberField label="Peak price starts (hour)" value={draft.peakStartHour} min={0} max={23} step={1} onChange={peakStartHour => patchDraft({ peakStartHour })} />
                  <NumberField label="Peak price ends (hour)" value={draft.peakEndHour} min={1} max={24} step={1} onChange={peakEndHour => patchDraft({ peakEndHour })} />
                  <NumberField label="Cost of money, discount rate (%)" value={draft.discountRatePct} min={0} max={50} step={0.5} onChange={discountRatePct => patchDraft({ discountRatePct })} />
                  <NumberField label="Years to assess" value={draft.analysisYears} min={1} max={40} step={1} onChange={analysisYears => patchDraft({ analysisYears })} />
                  <NumberField label="Electricity price rise per year (%)" value={draft.escalationPct} min={-10} max={30} step={0.5} onChange={escalationPct => patchDraft({ escalationPct })} />
                </div>
              </div>
            </details>
          </div>
        )}

        {step === "simulation" && (
          <div className="studio-stack">
            <div className="studio-actions">
              <button type="button" className="studio-button" onClick={simulate} disabled={running || !live.draft}>
                {running ? "Calculating..." : run ? "Calculate again" : "Calculate results"}
              </button>
              {stale && <span className="studio-note" role="status">You changed something. Calculate again to update the results.</span>}
            </div>
            {(runError ?? (!live.draft ? live.error : null)) && <p className="studio-error" role="alert">{runError ?? live.error}</p>}
            {run && <SimulationResults run={run} money={money} />}
          </div>
        )}

        {step === "results" && (
          run && sldContext
            ? <SingleLineDiagram sizing={run.sizing} context={sldContext} scenarios={scenarios} canTender={canTender} />
            : <div className="studio-empty"><p>Calculate the results first. The wiring diagram and equipment list come from them.</p><button type="button" className="studio-button" onClick={() => setStep("simulation")}>Go to results</button></div>
        )}

        <footer className="studio-stage-footer">
          <button type="button" className="studio-button-quiet" disabled={index === 0} onClick={() => setStep(STUDIO_STEPS[index - 1].id)}>Back</button>
          {index < STUDIO_STEPS.length - 1 && <button type="button" className="studio-button" onClick={() => setStep(STUDIO_STEPS[index + 1].id)}>Next: {STUDIO_STEPS[index + 1].label}</button>}
        </footer>
      </section>

      <div className="studio-hud" role="status" aria-live="polite">
        <HudItem label="Solar" value={live.sizing ? `${live.sizing.pv.actualKwp.toFixed(1)} kW` : "n/a"} />
        <HudItem label="Battery" value={live.sizing?.battery.product ? `${live.sizing.battery.nameplateKwh.toFixed(1)} kWh` : "none"} />
        <HudItem label="Cost" value={live.sizing ? formatCurrencyAmount(live.sizing.cost.total, live.sizing.cost.currency, "KE", 0) : "n/a"} />
        <HudItem label="Pays back in" value={run && !stale && run.preview.financial.simplePaybackYears !== null ? `${run.preview.financial.simplePaybackYears.toFixed(1)} years` : "calculate"} />
        <HudItem label="Design grade" value={run && !stale ? run.assessment.grade : "calculate"} />
      </div>
    </div>
  );
}

function SimulationResults({ run, money }: { run: StudioRun; money: (minor: number) => string }) {
  const { annual, months } = run.annual;
  const f = run.preview.financial;
  const verdict = investmentVerdict(f, money);
  const max = Math.max(1, ...months.map(month => Math.max(month.solarKwh, month.loadKwh + month.evKwh)));
  const hours = run.preview.hours;
  const hourMax = Math.max(1, ...hours.map(hour => Math.max(hour.solarAcKw, hour.loadKw + hour.evKw)));
  const checks = run.preview.warnings.filter(warning => warning.severity !== "info");
  return (
    <div className="studio-stack">
      <section className="studio-verdict" data-tone={verdict.tone} aria-labelledby="studio-verdict-title">
        <p className="studio-eyebrow">Estimate</p>
        <h3 id="studio-verdict-title">{verdict.headline}</h3>
        <p>{verdict.detail}</p>
      </section>
      <div className="studio-kpis studio-kpis-headline">
        <Kpi label="Upfront cost" value={money(run.inputs.financial.capexMinor)} />
        <Kpi label="Saving in year one" value={money(f.savingsYear1Minor)} tone={f.savingsYear1Minor > 0 ? "good" : "bad"} />
        <Kpi label="Pays for itself in" value={f.simplePaybackYears === null ? "Not within the period" : `${f.simplePaybackYears.toFixed(1)} years`} />
        <Kpi label="Power from solar" value={annual.renewableFrac === null ? "n/a" : `${Math.round(annual.renewableFrac * 100)}%`} />
      </div>

      <section className="studio-plain-block" aria-labelledby="studio-grade-title">
        <div className="studio-grade-inline" data-tone={run.assessment.score >= 70 ? "good" : run.assessment.score >= 40 ? "warn" : "bad"} aria-hidden="true">{run.assessment.grade}</div>
        <div>
          <h3 id="studio-grade-title">How well it is designed</h3>
          <p>{assessmentSummary(run.assessment)}</p>
          <details className="studio-details">
            <summary>See how the grade is worked out</summary>
            <div className="studio-details-body"><DesignAssessmentCard assessment={run.assessment} /></div>
          </details>
        </div>
      </section>

      <section className="studio-stack" aria-labelledby="studio-what-if-title">
        <div>
          <h3 id="studio-what-if-title">What could change the result</h3>
          <p>{sensitivitySummary(run.sensitivity, money)}</p>
        </div>
        <SensitivityTornado result={run.sensitivity} money={money} />
      </section>

      {checks.length > 0 && (
        <section aria-labelledby="studio-checks-title">
          <h3 id="studio-checks-title">Check with your installer</h3>
          <ul className="studio-checks">
            {checks.map(warning => <li key={warning.code} data-status={warning.severity === "error" ? "fail" : "warn"}><span className="studio-check-badge">{warning.severity === "error" ? "Fix" : "Check"}</span><div><small>{warning.message}</small></div></li>)}
          </ul>
        </section>
      )}

      <details className="studio-details">
        <summary>Energy and technical details</summary>
        <div className="studio-stack studio-details-body">
          <div className="studio-kpis">
            <Kpi label="Solar made in a year" value={`${Math.round(annual.solarKwh).toLocaleString("en-KE")} kWh`} />
            <Kpi label="Per kW of panels" value={`${Math.round(annual.solarKwh / Math.max(run.sizing.pv.actualKwp, 1e-9)).toLocaleString("en-KE")} kWh`} />
            <Kpi label="Solar used on site" value={annual.selfConsumptionFrac === null ? "n/a" : `${(annual.selfConsumptionFrac * 100).toFixed(1)}%`} />
            <Kpi label="Bought from the grid" value={`${Math.round(annual.gridImportKwh).toLocaleString("en-KE")} kWh`} />
            <Kpi label="Demand not met" value={`${annual.unservedKwh.toFixed(0)} kWh`} tone={annual.unservedKwh > 1 ? "bad" : undefined} />
            <Kpi label="Battery full cycles" value={annual.equivalentBatteryCycles.toFixed(0)} />
            <Kpi label="Return on investment (IRR)" value={f.irrFrac === null ? "n/a" : `${(f.irrFrac * 100).toFixed(1)}%`} />
            <Kpi label="Lifetime value (NPV)" value={money(f.npvMinor)} tone={f.npvMinor >= 0 ? "good" : "bad"} />
            <Kpi label="Cost per solar kWh (LCOE)" value={f.lcoeMinorPerKwh === null ? "n/a" : `${money(f.lcoeMinorPerKwh)}`} />
          </div>
          <figure className="studio-chart">
            <svg viewBox="0 0 720 230" role="img" aria-label="Monthly solar generation against demand over the simulated year">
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
            <figcaption><span className="studio-swatch studio-swatch-solar" /> Solar made <span className="studio-swatch studio-swatch-demand" /> Power used, kWh per month across a simulated year (every hour, 8,760 in all).</figcaption>
          </figure>
          <figure className="studio-chart">
            <svg viewBox="0 0 720 230" role="img" aria-label="A typical day: solar, power used, grid power and battery charge by hour">
              <polyline className="studio-line-solar" points={hours.map(hour => `${30 + hour.hour * 28},${190 - (hour.solarAcKw / hourMax) * 170}`).join(" ")} />
              <polyline className="studio-line-demand" points={hours.map(hour => `${30 + hour.hour * 28},${190 - ((hour.loadKw + hour.evKw) / hourMax) * 170}`).join(" ")} />
              <polyline className="studio-line-grid" points={hours.map(hour => `${30 + hour.hour * 28},${190 - (hour.gridImportKw / hourMax) * 170}`).join(" ")} />
              <polyline className="studio-line-soc" points={hours.map(hour => `${30 + hour.hour * 28},${190 - hour.socFrac * 170}`).join(" ")} />
              {[0, 6, 12, 18, 23].map(hour => <text key={hour} x={30 + hour * 28} y={208} textAnchor="middle" className="studio-axis">{String(hour).padStart(2, "0")}:00</text>)}
            </svg>
            <figcaption><span className="studio-swatch studio-swatch-solar" /> Solar <span className="studio-swatch studio-swatch-demand" /> Power used <span className="studio-swatch studio-swatch-grid" /> From the grid <span className="studio-swatch studio-swatch-soc" /> Battery charge (0 to 100%). A typical day.</figcaption>
          </figure>
        </div>
      </details>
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
