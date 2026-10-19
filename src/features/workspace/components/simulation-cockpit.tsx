"use client";

import { useEquipmentCatalog } from "@/features/equipment/use-equipment-catalog";
import { EquipmentCompatibility } from "./equipment-compatibility";
import { EquipmentSelection } from "./equipment-selection";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { runPreview } from "@/domain/engine";
import { energyInsights } from "@/domain/energy-insights";
import type { HourFlow } from "@/domain/schema";
import {
  draftToPreviewInputs,
  marketFor,
  resolveAutomaticDraft,
  type PlanDraft,
} from "@/features/workspace/plan-draft";
import { MONTH_NAMES } from "@/domain/solar-resource";
import { shadingLossFrac } from "@/domain/shading";
import { SolarProvenanceBadge } from "./solar-provenance-badge";
import {
  DEFAULT_SIZING_CATALOG,
  type SizingCatalog,
} from "@/domain/sizing/catalog";
import { PowerFlowDiagram } from "./power-flow-diagram";
import { MultiDayTimeline } from "./multi-day-timeline";
import { EnergyDonut } from "./energy-donut";
import { SimulationOperationsChart } from "./simulation-operations-chart";

import { runMultiDay } from "@/features/workspace/multi-day";
import { formatMoneyMinor } from "@/lib/format";
import {
  TICKS_PER_DAY,
  FRAME_MS,
  formatClock,
  interpolatedFlow,
  hourToTick,
} from "@/features/workspace/playback";
import {
  freshSimulationDraft,
  restoreSimulationSession,
  serializeSimulationSession,
  SIMULATION_SESSION_STORAGE_KEY,
  SIMULATION_SESSION_TTL_MS,
} from "@/features/workspace/simulation-session";

interface ScenarioOption {
  id: string;
  name: string;
  siteName: string;
}

interface SimulationCockpitProps {
  initialDraft: PlanDraft;
  scenarioId?: string;
  scenarioName?: string;
  siteName?: string;
  scenarios: ScenarioOption[];
  /** Sizing catalog loaded server-side from the database. */
  catalog?: SizingCatalog;
}

const SPEEDS = [1, 2, 4] as const;
type TemporarySessionStatus = "checking" | "inactive" | "active" | "expired";


function flowExplanation(hour: HourFlow, draft: PlanDraft): string {
  const demand = hour.loadKw + hour.evKw;
  if (hour.unservedKw > 0.01) {
    return `${hour.unservedKw.toFixed(1)} kW of demand is unserved because available generation, storage, and grid supply cannot cover this interval.`;
  }
  if (hour.generatorKw > 0.01) {
    return `The generator is supplying ${hour.generatorKw.toFixed(1)} kW while the battery remains at ${(hour.socFrac * 100).toFixed(0)}% state of charge.`;
  }
  if (hour.batteryKw > 0.01) {
    return `Solar is serving ${Math.min(hour.solarAcKw, demand).toFixed(1)} kW of demand and charging the battery at ${hour.batteryKw.toFixed(1)} kW.`;
  }
  if (hour.batteryKw < -0.01) {
    const peak = hour.hour >= draft.peakStartHour && hour.hour < draft.peakEndHour;
    return `The battery is supplying ${Math.abs(hour.batteryKw).toFixed(1)} kW${peak ? " during the configured peak tariff window" : " to reduce grid demand"}.`;
  }
  if (hour.gridExportKw > 0.01) {
    return `Site demand and battery charging are covered. ${hour.gridExportKw.toFixed(1)} kW of remaining solar is available for export.`;
  }
  if (hour.curtailedKw > 0.01) {
    return `${hour.curtailedKw.toFixed(1)} kW of solar is curtailed because demand is covered, the battery cannot accept more power, and export is unavailable.`;
  }
  if (hour.gridImportKw > 0.01) {
    return `The grid is supplying ${hour.gridImportKw.toFixed(1)} kW while the battery is idle or being protected at its reserve.`;
  }
  return "Demand is balanced with no material grid, battery, or generator flow in this interval.";
}

export function SimulationCockpit({ initialDraft, scenarioId, scenarioName, siteName, scenarios, catalog: initialCatalog = DEFAULT_SIZING_CATALOG }: SimulationCockpitProps) {
  const [, startTransition] = useTransition();
  const [draft, setDraft] = useState(initialDraft);
  const equipmentCatalog = useEquipmentCatalog(initialCatalog, draft.countryCode);
  const catalog = equipmentCatalog.catalog ?? initialCatalog;
  const draftRef = useRef(initialDraft);
  const sessionStartDraftRef = useRef(initialDraft);
  const dayNumberRef = useRef(1);
  const isSavedScenario = Boolean(scenarioId);
  const [sessionStatus, setSessionStatus] = useState<TemporarySessionStatus>(isSavedScenario ? "active" : "checking");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [remainingMinutes, setRemainingMinutes] = useState(30);
  const [dayNumber, setDayNumber] = useState(1);
  const midday = Math.round(TICKS_PER_DAY / 2);
  const [tick, setTick] = useState(midday);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [outlookDays, setOutlookDays] = useState(7);
  const setTickFromHour = (h: number) => setTick(hourToTick(h));

  const simulationActive = isSavedScenario || sessionStatus === "active";
  const generatedHistory = useMemo(() => {
    if (!simulationActive || !equipmentCatalog.ready) return null;
    try {
      return runMultiDay(draft, catalog, isSavedScenario ? outlookDays : dayNumber);
    } catch {
      return null;
    }
  }, [catalog, dayNumber, draft, equipmentCatalog.ready, isSavedScenario, outlookDays, simulationActive]);

  const multiDay = isSavedScenario || dayNumber >= 2 ? generatedHistory : null;

  const outcome = useMemo(() => {
    if (!equipmentCatalog.ready) return { result: null, activeDraft: null, sizing: null, error: equipmentCatalog.error ?? "Loading equipment for this market..." };
    if (!simulationActive) return { result: null, activeDraft: null, sizing: null, error: null };
    try {
      const resolved = resolveAutomaticDraft(draft, catalog);
      const baseResult = runPreview(draftToPreviewInputs(resolved.draft, { catalog }));
      const generatedResult = !isSavedScenario && generatedHistory?.latest
        ? { ...baseResult, ...generatedHistory.latest }
        : null;
      return {
        result: generatedResult ?? baseResult,
        activeDraft: resolved.draft,
        sizing: resolved.sizing,
        error: null,
      };
    } catch (error) {
      return { result: null, activeDraft: null, sizing: null, error: error instanceof Error ? error.message : "Simulation failed." };
    }
  }, [catalog, draft, equipmentCatalog.ready, equipmentCatalog.error, generatedHistory, isSavedScenario, simulationActive]);


  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    dayNumberRef.current = dayNumber;
  }, [dayNumber]);

  useEffect(() => {
    if (isSavedScenario) return;
    const restoreTimer = window.setTimeout(() => {
      const now = Date.now();
      let stored: string | null = null;
      try {
        stored = window.sessionStorage.getItem(SIMULATION_SESSION_STORAGE_KEY);
      } catch {
        setSessionStatus("inactive");
        return;
      }
      const restored = restoreSimulationSession(stored, now);
      if (restored) {
        setDraft(restored.draft);
        sessionStartDraftRef.current = restored.draft;
        setDayNumber(restored.dayNumber);
        setExpiresAt(restored.expiresAt);
        setRemainingMinutes(Math.max(1, Math.ceil((restored.expiresAt - now) / 60_000)));
        setSessionStatus("active");
        return;
      }
      if (stored) {
        window.sessionStorage.removeItem(SIMULATION_SESSION_STORAGE_KEY);
        setSessionStatus("expired");
      } else {
        setSessionStatus("inactive");
      }
    }, 0);
    return () => window.clearTimeout(restoreTimer);
  }, [isSavedScenario]);

  useEffect(() => {
    if (isSavedScenario || sessionStatus !== "active" || expiresAt === null) return;
    const expireIfNeeded = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        window.sessionStorage.removeItem(SIMULATION_SESSION_STORAGE_KEY);
        setRunning(false);
        setExpiresAt(null);
        setSessionStatus("expired");
        return;
      }
      setRemainingMinutes(Math.max(1, Math.ceil(remaining / 60_000)));
    };
    expireIfNeeded();
    const timer = window.setInterval(expireIfNeeded, 15_000);
    document.addEventListener("visibilitychange", expireIfNeeded);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", expireIfNeeded);
    };
  }, [expiresAt, isSavedScenario, sessionStatus]);

  useEffect(() => {
    if (isSavedScenario || sessionStatus !== "active") return;
    const markActivity = () => {
      const now = Date.now();
      setExpiresAt(now + SIMULATION_SESSION_TTL_MS);
      setRemainingMinutes(30);
      try {
        window.sessionStorage.setItem(SIMULATION_SESSION_STORAGE_KEY, serializeSimulationSession(draftRef.current, now, dayNumberRef.current));
      } catch {
        // The simulation remains usable if browser storage is unavailable.
      }
    };
    window.addEventListener("pointerdown", markActivity);
    window.addEventListener("keydown", markActivity);
    return () => {
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
    };
  }, [isSavedScenario, sessionStatus]);

  useEffect(() => {
    if (isSavedScenario || sessionStatus !== "active") return;
    try {
      const updatedAt = expiresAt === null ? Date.now() : expiresAt - SIMULATION_SESSION_TTL_MS;
      window.sessionStorage.setItem(SIMULATION_SESSION_STORAGE_KEY, serializeSimulationSession(draft, updatedAt, dayNumber));
    } catch {
      // The temporary session still works in memory when storage is blocked.
    }
  }, [dayNumber, draft, expiresAt, isSavedScenario, sessionStatus]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(
      () => {
        setTick((value) => {
          const next = value + speed;
          if (next >= TICKS_PER_DAY) {
            setDayNumber((d) => d + 1);
            return next % TICKS_PER_DAY;
          }
          return next;
        });
      },
      FRAME_MS,
    );
    return () => window.clearInterval(timer);
  }, [running, speed]);

  function openScenario(value: string) {
    window.location.assign(value ? `/workspace/simulate?scenario=${encodeURIComponent(value)}` : "/workspace/simulate");
  }

  function startTemporarySession() {
    const now = Date.now();
    const seedValues = new Uint32Array(3);
    window.crypto.getRandomValues(seedValues);
    const freshDraft = freshSimulationDraft(initialDraft, [seedValues[0] ?? 0, seedValues[1] ?? 0, seedValues[2] ?? 0]);
    sessionStartDraftRef.current = freshDraft;
    setDraft(freshDraft);
    setDayNumber(1);
    setTick(0);
    setRunning(false);
    setExpiresAt(now + SIMULATION_SESSION_TTL_MS);
    setRemainingMinutes(30);
    setSessionStatus("active");
    try {
      window.sessionStorage.setItem(SIMULATION_SESSION_STORAGE_KEY, serializeSimulationSession(freshDraft, now, 1));
    } catch {
      // In-memory simulation remains available for this page visit.
    }
  }

  function discardTemporarySession() {
    try {
      window.sessionStorage.removeItem(SIMULATION_SESSION_STORAGE_KEY);
    } catch {
      // There may be no browser storage to clear.
    }
    setRunning(false);
    setDayNumber(1);
    setExpiresAt(null);
    setSessionStatus("inactive");
  }

  if (!simulationActive) {
    const checking = sessionStatus === "checking";
    return (
      <div className="sim-shell">
        <header className="sim-heading">
          <div><p className="eyebrow"><span /> Full assessment: Simulation</p><h1>Simulation: test a change without saving</h1><p>Part of the full assessment. Start a temporary simulation or open a saved option.</p></div>
          <div className="sim-heading-tools">
            <label>Saved option<select value="" onChange={(event) => openScenario(event.target.value)}><option value="">New temporary simulation</option>{scenarios.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.siteName}: {scenario.name}</option>)}</select></label>
          </div>
        </header>
        <section className="sim-session-empty" aria-labelledby="simulation-session-title">
          <p className="sim-overline">{checking ? "Checking this browser tab" : sessionStatus === "expired" ? "Session expired" : "No active simulation"}</p>
          <h2 id="simulation-session-title">{checking ? "Looking for a recent simulation..." : sessionStatus === "expired" ? "Your unsaved simulation has expired." : "Start with a clean simulation."}</h2>
          {!checking && <p>{sessionStatus === "expired" ? "It was cleared after 30 minutes without activity. Saved scenarios are never removed by this timeout." : "Unsaved simulations stay in this browser tab and expire after 30 minutes without activity. Your saved scenarios remain available."}</p>}
          {!checking && <div className="sim-session-actions"><button type="button" className="primary-button" onClick={startTemporarySession}>Start new simulation</button><Link href="/workspace/plan">Save as a project option</Link></div>}
        </section>
      </div>
    );
  }

  if (!outcome.result) return <div>
    {equipmentCatalog.ready && <EquipmentSelection draft={draft} catalog={catalog} onChange={patch => { setDraft({ ...draft, ...patch }); setRunning(false); }} />}
    <p className="auth-error" role="alert">The simulation cannot run with these inputs: {outcome.error}</p>
    {equipmentCatalog.error && <button type="button" onClick={equipmentCatalog.retry}>Retry equipment lookup</button>}
    <button type="button" onClick={reset}>Reset current plan</button>
  </div>;

  const result = outcome.result;
  const activeDraft = outcome.activeDraft;
  const sizing = outcome.sizing;
  const previewInputs = draftToPreviewInputs(activeDraft, { catalog });
  if (!activeDraft || !sizing) return null;
  const clock = (tick / TICKS_PER_DAY) * 24;
  const point = interpolatedFlow(result.hours, clock);
  const demandKw = point.loadKw + point.evKw;
  const market = marketFor(activeDraft.countryCode);
  const systemCost = formatMoneyMinor(result.financial.systemCostDayMinor, market.currency, market.minorUnitExponent, market.countryCode);
  const insights = energyInsights(result);

  function updateDesignNumber(key: "peakLoadKw" | "backupHours" | "dcAcRatio", value: number) {
    startTransition(() => {
      setDraft((current) => ({ ...current, autoSize: true, [key]: value }));
      setDayNumber(1);
      setTick(0);
      setRunning(false);
    });
  }

  function updateDailyVariation(key: "loadVariabilityPct" | "cloudinessPct" | "evVariabilityPct", value: number) {
    startTransition(() => {
      setDraft((current) => ({ ...current, [key]: value }));
      setDayNumber(1);
      setTick(0);
      setRunning(false);
    });
  }

  function reset() {
    setDraft(isSavedScenario ? initialDraft : sessionStartDraftRef.current);
    setDayNumber(1);
    setTick(isSavedScenario ? midday : 0);
    setRunning(false);
  }

  // Append the next seeded day. runMultiDay recomputes the deterministic
  // sequence and carries battery SOC across every generated midnight.
  function nextDay() {
    setDayNumber((current) => current + 1);
    setTick(0);
    setRunning(true);
  }

  return (
    <div className="sim-shell">
      <header className="sim-heading">
        <div><p className="eyebrow"><span /> Full assessment: Simulation</p><h1>Simulation: test a change without saving</h1><p>Part of the full assessment. {scenarioName ? `${siteName}: ${scenarioName}` : `Fresh temporary simulation, day ${dayNumber}`}</p></div>
        <div className="sim-heading-tools">
          <label>Saved option<select value={scenarioId ?? ""} onChange={(event) => openScenario(event.target.value)}><option value="">New temporary simulation</option>{scenarios.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.siteName}: {scenario.name}</option>)}</select></label>
          <span className="preview-authority">Quick estimate, made in your browser</span>
        </div>
      </header>

      <section className={`sim-session-bar ${isSavedScenario ? "saved" : "temporary"}`} aria-label="Simulation session status">
        <div><strong>{isSavedScenario ? "Saved option" : `Temporary simulation, day ${dayNumber}`}</strong><span>{isSavedScenario ? "This option remains available in your workspace." : `Single-day session. Expires after inactivity, with about ${remainingMinutes} minutes remaining.`}</span></div>
        <div className="sim-session-actions">
          {isSavedScenario ? (
            <Link className="primary-button" href={`/workspace/projects/${scenarioId}`}>Back to project option →</Link>
          ) : (
            <Link className="primary-button" href="/workspace/plan">Save as a project option</Link>
          )}
          <button type="button" onClick={() => window.print()}>Print / Save PDF</button>
          {!isSavedScenario && <button type="button" onClick={discardTemporarySession}>Discard session</button>}
        </div>
      </section>

      <section className="sim-kpis" aria-label="Current calculated interval">
        <article><span>Solar generation</span><strong>{point.solarAcKw.toFixed(1)} kW</strong><small>{result.dispatch.solarKwhDay.toFixed(1)} kWh today</small></article>
        <article><span>Site demand</span><strong>{demandKw.toFixed(1)} kW</strong><small>{point.evKw.toFixed(1)} kW EV charging</small></article>
        <article><span>Battery state</span><strong>{(point.socFrac * 100).toFixed(0)}%</strong><small>{point.batteryKw > 0.01 ? "Charging" : point.batteryKw < -0.01 ? "Discharging" : "Idle"}</small></article>
        <article><span>Grid reliance</span><strong>{point.gridImportKw.toFixed(1)} kW</strong><small>{result.dispatch.renewableFrac === null ? "Not available" : `${(result.dispatch.renewableFrac * 100).toFixed(0)}% renewable share`}</small></article>
      </section>

      <details className="engineering-details is-spaced">
        <summary>Change equipment selection (optional)</summary>
        <EquipmentSelection draft={draft} catalog={catalog} onChange={patch => { setDraft({ ...draft, ...patch }); setRunning(false); }} />
      </details>
      <section className="sim-main-grid">
        <article className="sim-surface sim-flow-card">
          <div className="sim-section-head"><div><p>Calculated power flow</p><h2>{formatClock(clock)}</h2></div><span>{point.priceMinorPerKwh > 0 ? `${formatMoneyMinor(point.priceMinorPerKwh, market.currency, market.minorUnitExponent, market.countryCode)}/kWh` : "Tariff not entered"}</span></div>
          <PowerFlowDiagram point={point} demandKw={demandKw} hasGenerator={activeDraft.hasGenerator} />
          <div className="pf-legend" aria-hidden="true">
            <span className="pf-key pf-key-solar">Solar {point.solarAcKw.toFixed(1)} kW</span>
            <span className="pf-key pf-key-battery">Battery {point.batteryKw > 0.01 ? "charging" : point.batteryKw < -0.01 ? "discharging" : "idle"}</span>
            <span className="pf-key pf-key-grid">Grid {point.gridImportKw > 0.01 ? `import ${point.gridImportKw.toFixed(1)} kW` : point.gridExportKw > 0.01 ? `export ${point.gridExportKw.toFixed(1)} kW` : "idle"}</span>
          </div>
          <p className="sim-explanation"><strong>What is happening:</strong> {flowExplanation(point, activeDraft)}</p>
        </article>

        <aside className="sim-surface sim-controls-card">
          <p className="sim-overline">Simple what-if controls</p><h2>Test what the site needs</h2><p>The recommended equipment stays compatible as your needs change.</p>
          <label className="sim-number-field">Peak running load (kW)<input type="number" min="0.5" step="0.5" value={draft.peakLoadKw === 0 ? "" : draft.peakLoadKw} onChange={(event) => updateDesignNumber("peakLoadKw", Number(event.target.value) || 0)} /></label>
          <label>Backup required <strong>{draft.backupHours.toFixed(1)} hours</strong><input type="range" min="0" max={Math.max(12, initialDraft.backupHours * 2)} step="0.5" value={draft.backupHours} onChange={(event) => updateDesignNumber("backupHours", Number(event.target.value))} /></label>
          <label>Solar to inverter ratio <strong>{draft.dcAcRatio.toFixed(2)}</strong><input type="range" min="0.8" max="1.8" step="0.05" value={draft.dcAcRatio} onChange={(event) => updateDesignNumber("dcAcRatio", Number(event.target.value))} /></label>
          <label>Day-to-day load variation <strong>{draft.loadVariabilityPct.toFixed(0)}%</strong><input type="range" min="0" max="60" step="5" value={draft.loadVariabilityPct} onChange={(event) => updateDailyVariation("loadVariabilityPct", Number(event.target.value))} /></label>
          <label>Cloud cover variation <strong>{draft.cloudinessPct.toFixed(0)}%</strong><input type="range" min="0" max="80" step="5" value={draft.cloudinessPct} onChange={(event) => updateDailyVariation("cloudinessPct", Number(event.target.value))} /></label>
          {(draft.evDaytimeFlexibleKwh > 0 || draft.evEveningKwh > 0) && (
            <label>EV arrival variation <strong>{draft.evVariabilityPct.toFixed(0)}%</strong><input type="range" min="0" max="60" step="5" value={draft.evVariabilityPct} onChange={(event) => updateDailyVariation("evVariabilityPct", Number(event.target.value))} /></label>
          )}
          <button type="button" className="oauth-button" onClick={reset}>Reset current plan</button>
        </aside>
      </section>

      <section className="sim-surface sim-recommendation" aria-label="Current buildable recommendation">
        <div className="sim-section-head"><div><p>Current buildable recommendation</p><h2>{sizing.architecture} {sizing.phase} system</h2></div>{activeDraft.autoCost && sizing.cost.currency === "KES" ? <strong>{sizing.cost.currency} {sizing.cost.total.toLocaleString("en")}</strong> : null}</div>
        <dl className="sizing-grid"><div><dt>Solar</dt><dd>{sizing.pv.panelCount} panels</dd><small>{sizing.pv.actualKwp.toFixed(1)} kWp, {sizing.pv.panel.model}</small></div><div><dt>Inverter</dt><dd>{sizing.inverter.units} unit{sizing.inverter.units === 1 ? "" : "s"}</dd><small>{sizing.inverter.product.model}</small></div><div><dt>Battery</dt><dd>{sizing.battery.modules} module{sizing.battery.modules === 1 ? "" : "s"}</dd><small>{sizing.battery.nameplateKwh.toFixed(1)} kWh nominal / {sizing.battery.usableKwh.toFixed(1)} kWh usable / {sizing.battery.designUsableKwh.toFixed(1)} kWh at design end of life</small></div><div><dt>Design check</dt><dd>{sizing.warnings.length === 0 ? "Catalog checks passed" : `${sizing.warnings.length} item${sizing.warnings.length === 1 ? "" : "s"} to confirm`}</dd><small>{sizing.catalogVersion}</small></div></dl>
      </section>

      <EquipmentCompatibility sizing={sizing} />
      <section className="sim-surface sim-timeline-card">
        <div className="sim-section-head"><div><p>Simulation day {dayNumber}</p><h2>Solar, demand, storage, and grid</h2></div><div className="sim-playback"><button type="button" className="primary-button" onClick={nextDay}>Generate next day &rarr;</button><button type="button" onClick={() => setRunning((value) => !value)}>{running ? "Pause" : "Play"}</button>{SPEEDS.map((value) => <button key={value} type="button" className={speed === value ? "active" : ""} onClick={() => setSpeed(value)}>{value}x</button>)}</div></div>
        <SimulationOperationsChart result={result} cursor={clock} dayNumber={dayNumber} onPick={(value) => { setTickFromHour(value); setRunning(false); }} />
        <div className="sim-scrubber"><input type="range" min="0" max={TICKS_PER_DAY - 1} value={tick} aria-label="Simulation time" aria-valuetext={formatClock(clock)} onChange={(event) => { setTick(Number(event.target.value)); setRunning(false); }} /><div><span>00:00</span><strong>{formatClock(clock)}</strong><span>23:59</span></div></div>
      </section>

      <section className="sim-outcomes">
        <article><span>Grid import</span><strong>{result.dispatch.gridImportKwhDay.toFixed(1)} kWh/day</strong></article>
        <article><span>Battery throughput</span><strong>{result.dispatch.batteryThroughputKwhDay.toFixed(1)} kWh/day</strong></article>
        <article><span>Curtailed solar</span><strong>{result.dispatch.curtailedKwhDay.toFixed(1)} kWh/day</strong></article>
        <article><span>Operating cost</span><strong>{systemCost}</strong></article>
      </section>

      {result.dispatch.unservedKwhDay > 0.01 ? (
        <div className="sim-takeaway-banner is-alert" role="status">
          <strong>Simulation takeaway:</strong> {result.dispatch.unservedKwhDay.toFixed(1)} kWh/day of demand cannot be met by this configuration. Consider increasing solar array capacity or battery storage.
        </div>
      ) : (
        <div className="sim-takeaway-banner" role="status">
          <strong>Simulation takeaway:</strong> Solar and battery cover {((insights.renewableFrac ?? 0) * 100).toFixed(0)}% of site demand, reducing grid imports to {result.dispatch.gridImportKwhDay.toFixed(1)} kWh/day with zero unserved load.
        </div>
      )}

      <section className="sim-surface energy-insights" aria-labelledby="energy-story-title">
        <div className="sim-section-head"><div><p>Energy story</p><h2 id="energy-story-title">Where energy came from and where solar went</h2></div></div>
        <div className="energy-donut-grid">
          <EnergyDonut title="How demand was supplied" centre={`${((insights.renewableFrac ?? 0) * 100).toFixed(0)}% renewable`} slices={insights.demandSupply} />
          <EnergyDonut title="Where solar energy went" centre={`${(result.dispatch.selfConsumptionFrac === null ? 0 : result.dispatch.selfConsumptionFrac * 100).toFixed(0)}% on site`} slices={insights.solarDestination} />
        </div>
        <p className="sim-basis" role="note">Battery is shown as a delivery path because stored energy was supplied earlier by solar or the grid. Percentages use the conserved hourly simulation flows.</p>
      </section>

      {multiDay && (
        <section className="sim-surface sim-multiday">
          <div className="sim-section-head">
            <div><p>{isSavedScenario ? "Saved-scenario forecast" : "Generated session history"}</p><h2>Day 1 to day {multiDay.days}</h2></div>
            {isSavedScenario && <div className="sim-playback">
              {[7, 14, 30, 60].map((value) => (
                <button key={value} type="button" className={outlookDays === value ? "active" : ""} onClick={() => setOutlookDays(value)}>{value} days</button>
              ))}
            </div>}
          </div>
          <MultiDayTimeline data={multiDay} />
          <div className="sim-outcomes sim-multiday-kpis">
            <article><span>Solar range</span><strong>{Math.min(...multiDay.daily.map((day) => day.solarKwh)).toFixed(1)}-{Math.max(...multiDay.daily.map((day) => day.solarKwh)).toFixed(1)} kWh/day</strong></article>
            <article><span>Demand range</span><strong>{Math.min(...multiDay.daily.map((day) => day.demandKwh)).toFixed(1)}-{Math.max(...multiDay.daily.map((day) => day.demandKwh)).toFixed(1)} kWh/day</strong></article>
            <article><span>Avg grid import</span><strong>{(multiDay.totalGridImportKwh / multiDay.days).toFixed(1)} kWh/day</strong></article>
            <article><span>Battery limits</span><strong>{multiDay.daily.filter((day) => day.minSocFrac <= activeDraft.reservePct / 100 + 0.001).length} reserve / {multiDay.daily.filter((day) => day.maxSocFrac >= 0.999).length} full days</strong></article>
          </div>
          <p className="sim-basis" role="note">{isSavedScenario ? "Synthetic planning forecast." : "Generated temporary-session history."} Seeded weather persists in clear and cloudy spells; weekday, weekend, occupancy, load events and EV sessions vary automatically. Battery charge carries across midnight. This is reproducible scenario generation, not measured telemetry.</p>
        </section>
      )}

      <p className="sim-basis" role="note"><SolarProvenanceBadge source={previewInputs.solarResource.source} /> Expected representative day computed at one-hour resolution and interpolated for smooth playback. Solar resource: {previewInputs.solarResource.peakSunHours} peak sun hours for the {MONTH_NAMES[(previewInputs.solarResource.month ?? 6) - 1]} representative day from {previewInputs.solarResource.source}; the annual assessment uses the full {previewInputs.solarResource.monthlyPeakSunHours ? "12-month seasonal profile" : "representative-day repeat"}.{previewInputs.solarResource.shadeFactorByMonthHour ? ` Rooftop shading: ${Math.round(shadingLossFrac(previewInputs.solarResource.shadeFactorByMonthHour, previewInputs.solarResource.monthlyPeakSunHours ?? []) * 100)}% annual loss.` : ""} Demand basis: {activeDraft.loadShape} template at {activeDraft.dailyLoadKwh} kWh/day. This is a simulation, not live site telemetry.</p>
    </div>
  );
}
