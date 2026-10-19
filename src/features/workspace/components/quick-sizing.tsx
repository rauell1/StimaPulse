"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { BuildableSystem, SizingCatalog } from "@/domain/sizing";
import { sizeSystem } from "@/domain/sizing";
import { formatCurrencyAmount, formatNumber } from "@/lib/format";
import { draftToSizingRequest, type PlanDraft } from "../plan-draft";
import {
  batteryOptions, brandOptions, classOptions, defaultQuickInputs, inverterOptions, quickDraft, quickSavings,
  reconcileEquipment, storageCost, suggestedUnits, type InverterClass, type QuickInputs,
} from "../quick-sizing";
import { NumberField, Toggle } from "./assessment-controls";
import styles from "./quick-sizing.module.css";

const BomDetails = dynamic(() => import("./bom-details").then((m) => m.BomDetails), { loading: () => <p role="status">Preparing the quotation…</p> });

export interface QuickSizingProject { id: string; name: string }

const kes = (amount: number) => formatCurrencyAmount(amount, "KES");
const num = (value: number, digits = 1) => formatNumber(value, "KE", { maximumFractionDigits: digits });

/** The installer sizing sheet: one screen from size or load to equipment, checks, quotation and payback. */
export function QuickSizing({ catalog, baseDraft, defaultTariffMajor, projects }: {
  catalog: SizingCatalog;
  baseDraft: PlanDraft;
  defaultTariffMajor: number;
  projects: QuickSizingProject[];
}) {
  const router = useRouter();
  const [inputs, setInputs] = useState<QuickInputs>(() => defaultQuickInputs(catalog, defaultTariffMajor));
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [handoff, setHandoff] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });

  function update(patch: Partial<QuickInputs>) {
    setInputs(current => reconcileEquipment({ ...current, ...patch }, catalog));
  }

  const inverters = inverterOptions(catalog, inputs.brand, inputs.inverterClass);
  const inverter = inverters.find(item => item.id === inputs.inverterId);
  const batteries = batteryOptions(catalog, inverter);
  const panels = catalog.panels.filter(item => !item.profile);

  const result = useMemo((): { draft: PlanDraft; sizing: BuildableSystem } | { error: string } => {
    try {
      const draft = quickDraft(inputs, catalog, baseDraft);
      return { draft, sizing: sizeSystem(draftToSizingRequest(draft), catalog) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "This combination cannot be sized." };
    }
  }, [inputs, catalog, baseDraft]);
  const sizing = "sizing" in result ? result.sizing : null;
  const savings = sizing && inputs.tariffMajor > 0 ? quickSavings({
    pvKwp: sizing.pv.actualKwp, capex: sizing.cost.total, storageCost: storageCost(sizing),
    replacementYear: sizing.batteryPerformance?.replacementYear ?? null, yieldKwhPerKwpDay: inputs.yieldKwhPerKwpDay,
    selfUseFrac: inputs.selfUsePct / 100, tariffMajor: inputs.tariffMajor, escalationFrac: inputs.escalationPct / 100,
  }) : null;

  async function continueToSave() {
    if (!("draft" in result) || !projectId) return;
    setHandoff({ busy: true, error: null });
    const key = `new:${projectId}`;
    const project = projects.find(item => item.id === projectId);
    const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" }).format(new Date());
    try {
      const current = await fetch(`/api/assessment-drafts?key=${encodeURIComponent(key)}`, { cache: "no-store" });
      const { revision } = await current.json();
      if (!current.ok || !Number.isInteger(revision)) throw new Error();
      const saved = await fetch("/api/assessment-drafts", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, revision, value: { draft: result.draft, siteId: projectId, name: `${project?.name ?? "Project"} quick sizing, ${month}`, step: 2 } }),
      });
      if (!saved.ok) throw new Error();
      router.push(`/workspace/plan?site=${encodeURIComponent(projectId)}`);
    } catch {
      setHandoff({ busy: false, error: "The sizing could not be carried over. Check your connection and try again." });
    }
  }

  const battery = sizing?.battery;
  return <>
    {sizing && <section className={styles.tiles} aria-label="System summary">
      <div className={styles.tileDark}><p>PV array</p><strong>{num(sizing.pv.actualKwp, 2)} kWp</strong><span>{sizing.pv.panelCount} × {sizing.pv.panel.watts} W, {sizing.pv.stringCount} string{sizing.pv.stringCount === 1 ? "" : "s"} of {sizing.pv.panelsPerString}</span></div>
      <div className={styles.tileDark}><p>Inverter</p><strong>{num(sizing.inverter.acKw)} kW</strong><span>{sizing.inverter.units} × {sizing.inverter.product.model}</span></div>
      <div className={styles.tileDark}><p>Battery</p><strong>{battery?.product ? `${num(battery.nameplateKwh, 2)} kWh` : "None"}</strong><span>{battery?.product ? `${battery.modules} module${battery.modules === 1 ? "" : "s"}${battery.banks > 1 ? ` in ${battery.banks} banks` : ""}, ${num(battery.usableKwh)} kWh usable` : "Grid-tied system"}</span></div>
      <div className={styles.tileAccent}><p>Total incl. VAT</p><strong>{kes(sizing.cost.total)}</strong><span>{kes(sizing.cost.total / sizing.pv.actualKwp)} per kWp</span></div>
      <div className={styles.tile}><p>Simple payback</p><strong>{savings ? savings.paybackYears === null ? "Over 25 years" : `${num(savings.paybackYears)} years` : "Enter the tariff"}</strong><span>{savings?.irr != null ? `IRR ${num(savings.irr * 100)}%` : "Quick estimate"}</span></div>
    </section>}
  <div className={styles.layout}>
    <div className={styles.inputs}>
      <section className="ws-card" aria-labelledby="qs-size">
        <h2 id="qs-size" className={styles.cardTitle}>A. System size</h2>
        <div className={`ws-form ${styles.fields}`}>
          <label className={styles.wide}><span className="field-name">Sizing method</span>
            <select value={inputs.method} onChange={e => update({ method: e.target.value as QuickInputs["method"] })}>
              <option value="direct">Direct size entry</option>
              <option value="load">Load-based (peak load × 1.25)</option>
            </select>
          </label>
          {inputs.method === "direct" && <NumberField label="Target system size" suffix="kW" value={inputs.targetKw} min={1} step={0.5} onChange={v => update({ targetKw: v })} />}
          <NumberField label="Daily use" suffix="kWh/day" value={inputs.dailyLoadKwh} step={1} onChange={v => update({ dailyLoadKwh: v })} />
          <NumberField label="Peak load" suffix="kW" value={inputs.peakLoadKw} step={0.5} onChange={v => update({ peakLoadKw: v })} />
          <NumberField label="Essential load in an outage" suffix="kW" value={inputs.essentialLoadKw} step={0.5} max={inputs.peakLoadKw} onChange={v => update({ essentialLoadKw: v })} />
          <NumberField label="Backup" suffix="hours" value={inputs.backupHours} step={0.5} max={168} onChange={v => update({ backupHours: v })} />
        </div>
        <p className={styles.note}>The battery is sized for the essential load over the backup hours, at end of life.</p>
      </section>

      <section className="ws-card" aria-labelledby="qs-inverter">
        <h2 id="qs-inverter" className={styles.cardTitle}>B. Inverter</h2>
        <div className={`ws-form ${styles.fields}`}>
          <label><span className="field-name">Brand</span>
            <select value={inputs.brand} onChange={e => update({ brand: e.target.value, inverterId: "", inverterUnits: 0 })}>
              {brandOptions(catalog).map(brand => <option key={brand}>{brand}</option>)}
            </select>
          </label>
          <label><span className="field-name">Voltage class</span>
            <select value={inputs.inverterClass} onChange={e => update({ inverterClass: e.target.value as InverterClass, inverterId: "", inverterUnits: 0 })}>
              {classOptions(catalog, inputs.brand).map(item => <option key={item} value={item}>{item === "Grid-Tied" ? "Grid-tied (no battery)" : `${item} battery`}</option>)}
            </select>
          </label>
          <label className={styles.wide}><span className="field-name">Model</span>
            <select value={inputs.inverterId} onChange={e => update({ inverterId: e.target.value, inverterUnits: 0 })}>
              {inverters.map(item => <option key={item.id} value={item.id}>{item.model} · {num(item.ratedAcKw)} kW {item.phase} · {kes(item.price)}</option>)}
            </select>
          </label>
          <label><span className="field-name">Units</span>
            <input type="number" min={0} step={1} value={inputs.inverterUnits || ""} placeholder={inverter ? `Suggested: ${inputs.method === "direct" ? suggestedUnits(inputs, inverter) : sizing?.inverter.units ?? 1}` : ""}
              onChange={e => update({ inverterUnits: Number.isFinite(e.target.valueAsNumber) ? Math.max(0, Math.round(e.target.valueAsNumber)) : 0 })} />
          </label>
        </div>
        {inverter && <p className={styles.note}>{num(inverter.ratedAcKw)} kW {inverter.phase}, up to {num(inverter.maxPvKwp)} kWp of PV per unit{inverter.maxBatteryCurrentA ? `, ${inverter.maxBatteryCurrentA} A battery port` : ""}. Leave units blank to use the suggestion.</p>}
      </section>

      <section className="ws-card" aria-labelledby="qs-pv">
        <h2 id="qs-pv" className={styles.cardTitle}>C. PV array</h2>
        <div className={`ws-form ${styles.fields}`}>
          <label className={styles.wide}><span className="field-name">Panel</span>
            <select value={inputs.panelId} onChange={e => update({ panelId: e.target.value })}>
              {panels.map(item => <option key={item.id} value={item.id}>{item.brand} {item.model} · {kes(item.price)}</option>)}
            </select>
          </label>
          <NumberField label="DC/AC ratio" value={inputs.dcAcRatio} min={0.8} max={2} step={0.05} onChange={v => update({ dcAcRatio: v })} />
          <label><span className="field-name">Panels per string</span>
            <input type="number" min={0} step={1} value={inputs.panelsPerString || ""} placeholder={sizing ? `Suggested: ${sizing.pv.panelsPerString}` : ""}
              onChange={e => update({ panelsPerString: Number.isFinite(e.target.valueAsNumber) ? Math.max(0, Math.round(e.target.valueAsNumber)) : 0 })} />
          </label>
        </div>
      </section>

      <section className="ws-card" aria-labelledby="qs-battery">
        <h2 id="qs-battery" className={styles.cardTitle}>D. Battery</h2>
        {batteries.length === 0
          ? <p className={styles.note}>Grid-tied inverter: no battery in this configuration.</p>
          : <div className={`ws-form ${styles.fields}`}>
            <label className={styles.wide}><span className="field-name">Battery</span>
              <select value={inputs.batteryId ?? ""} onChange={e => update({ batteryId: e.target.value })}>
                {batteries.map(item => <option key={item.id} value={item.id}>{item.brand} {item.model} · {num(item.moduleKwh, 2)} kWh · {kes(item.price)}</option>)}
              </select>
            </label>
            <NumberField label="Usable depth of discharge" suffix="%" value={inputs.batteryDodPct} min={50} max={100} onChange={v => update({ batteryDodPct: v })} />
            <NumberField label="Load while the sun is up" suffix="kW" value={inputs.daytimeLoadKw} step={0.5} hint="0 checks recharge from solar alone." onChange={v => update({ daytimeLoadKw: v })} />
          </div>}
      </section>

      <section className="ws-card" aria-labelledby="qs-quote">
        <h2 id="qs-quote" className={styles.cardTitle}>E. Quote and savings assumptions</h2>
        <div className={`ws-form ${styles.fields}`}>
          <NumberField label="Grid tariff" suffix="KES/kWh" value={inputs.tariffMajor} step={0.5} blankWhenZero placeholder="From the bill" onChange={v => update({ tariffMajor: v })} />
          <NumberField label="Tariff rise" suffix="%/year" value={inputs.escalationPct} max={30} step={0.5} onChange={v => update({ escalationPct: v })} />
          <NumberField label="Specific yield" suffix="kWh/kWp/day" value={inputs.yieldKwhPerKwpDay} min={1} max={8} step={0.1} onChange={v => update({ yieldKwhPerKwpDay: v })} />
          <NumberField label="Self-consumption" suffix="%" value={inputs.selfUsePct} max={100} step={5} onChange={v => update({ selfUsePct: v })} />
          <NumberField label="VAT on the quotation" suffix="%" value={inputs.vatPct} max={100} onChange={v => update({ vatPct: v })} />
          <div className={styles.wide}><Toggle label="Include generator integration" checked={inputs.hasGenerator} onChange={v => update({ hasGenerator: v })} /></div>
        </div>
      </section>
    </div>

    <div className={styles.results}>
      {"error" in result
        ? <section className="ws-card" role="alert"><h2 className={styles.cardTitle}>This combination cannot be built</h2><p>{result.error}</p><p className={styles.note}>Change the model, the number of units or the load.</p></section>
        : sizing && <>

          {savings && <section className="ws-card" aria-labelledby="qs-savings">
            <h2 id="qs-savings" className={styles.cardTitle}>Savings and payback (25 years)</h2>
            <dl className={styles.savings}>
              <div><dt>Year-1 net savings</dt><dd>{kes(savings.year1)}</dd></div>
              <div><dt>Simple payback</dt><dd>{savings.paybackYears === null ? "Over 25 years" : `${num(savings.paybackYears)} years`}</dd></div>
              <div><dt>IRR</dt><dd>{savings.irr === null ? "Not reached" : `${num(savings.irr * 100)}%`}</dd></div>
              <div><dt>25-year net savings</dt><dd>{kes(savings.netSavings)}</dd></div>
            </dl>
            <p className={styles.note}>Quick estimate: {num(inputs.yieldKwhPerKwpDay)} kWh/kWp/day, {inputs.selfUsePct}% used on site, 0.5% panel degradation a year, maintenance at 1.5% of cost rising 5% a year{battery?.product ? " and one battery replacement at 60% of the storage cost" : ""}. The full calculation replaces it with an hourly model of the site.</p>
          </section>}

          <section className="ws-card" aria-labelledby="qs-quotation">
            <h2 id="qs-quotation" className={styles.cardTitle}>Engineering checks, quotation and cables</h2>
            <BomDetails sizing={sizing} />
          </section>

          <section className="ws-card" aria-labelledby="qs-save">
            <h2 id="qs-save" className={styles.cardTitle}>Save and make the proposal</h2>
            {projects.length === 0
              ? <p>Add a project with solar, grid or EV charging first. <Link href="/workspace/projects?new=1">Create a project</Link></p>
              : <div className={`ws-form ${styles.fields}`}>
                <label className={styles.wide}><span className="field-name">Project</span>
                  <select value={projectId} onChange={e => setProjectId(e.target.value)}>
                    {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <button type="button" className={`primary-button ${styles.wide}`} disabled={handoff.busy} aria-busy={handoff.busy} onClick={continueToSave}>{handoff.busy ? "Opening…" : "Continue to save and calculate"}</button>
                {handoff.error && <p className={`${styles.wide} auth-error`} role="alert">{handoff.error}</p>}
              </div>}
            <p className={styles.note}>Opens this sizing in the assessment&apos;s final step. Add the tariff evidence there and run the full calculation to produce the proposal.</p>
          </section>
        </>}
    </div>
  </div>
  </>;
}
