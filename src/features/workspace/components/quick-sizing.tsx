"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { SizingCatalog } from "@/domain/sizing";
import {
  APPROVED_REGIONAL_TARIFFS,
  EPRA_KPLC_EMOBILITY_TOU,
  computeAllInRate,
  KPLC_STANDARD_SURCHARGES,
} from "@/domain/tariffs";
import { formatCurrencyAmount, formatNumber } from "@/lib/format";
import type { PlanDraft } from "../plan-draft";

const QUICK_KPLC_SCHEDULES = [...APPROVED_REGIONAL_TARIFFS, EPRA_KPLC_EMOBILITY_TOU];
import {
  batteryOptions, brandOptions, classOptions, defaultQuickInputs, groupQuotation, inverterOptions,
  reconcileEquipment, runQuickSizing, suggestedUnits, type InverterClass, type QuickInputs,
} from "../quick-sizing";
import { NumberField, Toggle } from "./assessment-controls";
import { getGlossaryHint, getLevelInfo } from "../glossary";
import styles from "./quick-sizing.module.css";

const BomDetails = dynamic(() => import("./bom-details").then((m) => m.BomDetails), {
  loading: () => <p role="status">Preparing the quotation...</p>,
});

export interface QuickSizingProject { id: string; name: string }

const kes = (amount: number) => formatCurrencyAmount(amount, "KES");
const num = (value: number, digits = 1) => formatNumber(value, "KE", { maximumFractionDigits: digits });

/** The installer sizing sheet: one screen from size or load to equipment, checks, quotation and payback. */
export function QuickSizing({
  catalog,
  baseDraft,
  defaultTariffMajor,
  initialInputs,
  projects,
  initialProjectId,
}: {
  catalog: SizingCatalog;
  baseDraft: PlanDraft;
  defaultTariffMajor: number;
  /** Answers carried over from the estimate on Home. */
  initialInputs?: QuickInputs;
  projects: QuickSizingProject[];
  initialProjectId?: string;
}) {
  const router = useRouter();
  const [inputs, setInputs] = useState<QuickInputs>(() => initialInputs ?? defaultQuickInputs(catalog, defaultTariffMajor));
  const [projectId, setProjectId] = useState(() =>
    initialProjectId && projects.some(p => p.id === initialProjectId) ? initialProjectId : (projects[0]?.id ?? "")
  );
  const [handoff, setHandoff] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });

  function update(patch: Partial<QuickInputs>) {
    setInputs(current => reconcileEquipment({ ...current, ...patch }, catalog));
  }

  const inverters = inverterOptions(catalog, inputs.brand, inputs.inverterClass);
  const inverter = inverters.find(item => item.id === inputs.inverterId);
  const batteries = batteryOptions(catalog, inverter);
  const panels = catalog.panels.filter(item => !item.profile);

  const result = useMemo(() => runQuickSizing(inputs, catalog, baseDraft), [inputs, catalog, baseDraft]);
  const sizing = "sizing" in result ? result.sizing : null;
  const savings = "savings" in result ? result.savings : null;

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
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key,
          revision,
          value: { draft: result.draft, siteId: projectId, name: `${project?.name ?? "Project"} quick quote, ${month}`, step: 2 },
        }),
      });
      if (!saved.ok) throw new Error();
      router.push(`/workspace/plan?site=${encodeURIComponent(projectId)}`);
    } catch {
      setHandoff({ busy: false, error: "The sizing could not be carried over. Check your connection and try again." });
    }
  }

  const battery = sizing?.battery;

  // Single-sentence answer, matching the style on Home
  let answer = "Enter a system size of at least 1 kW.";
  if (sizing) {
    const { units, product } = sizing.inverter;
    const invText = units > 1 ? `${units} × ${num(product.ratedAcKw)} kW ${product.brand} inverters` : `a ${num(product.ratedAcKw)} kW ${product.brand} inverter`;
    const batText = battery?.nameplateKwh ? ` and ${num(battery.nameplateKwh)} kWh of battery` : "";
    const pbText = !savings
      ? " Add your electricity price to see the payback."
      : savings.paybackYears === null
        ? " At this price it does not pay for itself within 25 years."
        : ` It pays for itself in about ${num(savings.paybackYears)} years.`;
    answer = `${num(sizing.pv.actualKwp)} kWp of solar panels with ${invText}${batText} costs about ${kes(sizing.cost.total)} installed, including VAT.${pbText}`;
  } else if ("error" in result) {
    answer = result.error;
  }

  // One-line equipment summary for closed disclosure state
  const equipmentSummaryLine = sizing
    ? `${sizing.inverter.units > 1 ? `${sizing.inverter.units} × ` : ""}${sizing.inverter.product.brand} ${sizing.inverter.product.model}, ${sizing.pv.panelCount} × ${sizing.pv.panel.brand} ${sizing.pv.panel.watts} W${battery?.product ? `, ${battery.modules} × ${battery.product.brand} ${num(battery.product.moduleKwh, 1)} kWh` : ""}`
    : "Choose inverter, panels and battery";

  // Grouped quotation lines
  const quoteGroups = sizing ? groupQuotation(sizing) : [];

  // Compatibility checks: show problems, hide passes
  const compatibilityChecks = sizing?.equipmentCompatibility ?? [];
  const failedChecks = compatibilityChecks.filter(c => c.status === "fail");
  const passedChecks = compatibilityChecks.filter(c => c.status === "pass");

  return (
    <>
      <p className={styles.answer} aria-live="polite">{answer}</p>

      {sizing && (
        <section className={styles.tiles} aria-label="System summary">
          <div className={styles.tileDark}>
            <p>PV array</p>
            <strong>{num(sizing.pv.actualKwp, 2)} kWp</strong>
            <span>{sizing.pv.panelCount} × {sizing.pv.panel.watts} W, {sizing.pv.stringCount} string{sizing.pv.stringCount === 1 ? "" : "s"}</span>
          </div>
          <div className={styles.tileDark}>
            <p>Inverter</p>
            <strong>{num(sizing.inverter.acKw)} kW</strong>
            <span>{sizing.inverter.units} × {sizing.inverter.product.model}</span>
          </div>
          <div className={styles.tileDark}>
            <p>Battery</p>
            <strong>{battery?.product ? `${num(battery.nameplateKwh, 2)} kWh` : "None"}</strong>
            <span>{battery?.product ? `${battery.modules} module${battery.modules === 1 ? "" : "s"}, ${num(battery.usableKwh)} kWh usable` : "Grid-tied system"}</span>
          </div>
          <div className={styles.tileAccent}>
            <p>Total incl. VAT</p>
            <strong>{kes(sizing.cost.total)}</strong>
            <span>{kes(sizing.cost.total / sizing.pv.actualKwp)} per kWp</span>
          </div>
          <div className={styles.tile}>
            <p>Estimated payback</p>
            <strong>{savings ? savings.paybackYears === null ? "Over 25 years" : `${num(savings.paybackYears)} years` : "Enter electricity price"}</strong>
            <span>{savings?.irr != null ? `IRR ${num(savings.irr * 100)}%` : "Quick estimate"}</span>
          </div>
        </section>
      )}

      <div className={styles.layout}>
        <div className={styles.inputs}>
          {/* Section A: 4-5 core inputs visible by default */}
          <section className="ws-card" aria-labelledby="qs-size">
            <h2 id="qs-size" className={styles.cardTitle}>System size and power needs</h2>
            <div className={`ws-form ${styles.fields}`}>
              <label className={styles.wide}>
                <span className="field-name">Sizing method</span>
                <select value={inputs.method} onChange={e => update({ method: e.target.value as QuickInputs["method"] })}>
                  <option value="direct">Direct size entry</option>
                  <option value="load">Load-based (peak load × 1.25)</option>
                </select>
              </label>
              {inputs.method === "direct" && (
                <NumberField
                  label="Target system size"
                  suffix="kW"
                  value={inputs.targetKw}
                  min={1}
                  step={0.5}
                  hint={getGlossaryHint("kw")}
                  onChange={v => update({ targetKw: v })}
                />
              )}
              <NumberField
                label="Daily use"
                suffix="kWh/day"
                value={inputs.dailyLoadKwh}
                step={1}
                hint={getGlossaryHint("kwh")}
                onChange={v => update({ dailyLoadKwh: v })}
              />
              <NumberField
                label="Peak load"
                suffix="kW"
                value={inputs.peakLoadKw}
                step={0.5}
                hint="Highest power drawn at once."
                onChange={v => update({ peakLoadKw: v })}
              />
              <NumberField
                label="Backup in a power cut"
                suffix="hours"
                value={inputs.backupHours}
                step={0.5}
                max={168}
                hint="0 for grid-tied without battery."
                onChange={v => update({ backupHours: v })}
              />
              {inputs.backupHours > 0 && (
                <NumberField
                  label="Essential load in an outage"
                  suffix="kW"
                  value={inputs.essentialLoadKw}
                  step={0.5}
                  max={inputs.peakLoadKw}
                  hint="Critical circuits to keep running."
                  onChange={v => update({ essentialLoadKw: v })}
                />
              )}
              <label>
                <span className="field-name">KPLC tariff preset (optional)</span>
                <select
                  defaultValue=""
                  onChange={e => {
                    const chosen = QUICK_KPLC_SCHEDULES.find(item => item.slug === e.target.value);
                    if (!chosen) return;
                    const maxMinor = Math.max(...chosen.structure.energyWindows.map(w => w.pricePerKwhMinor));
                    const allInMinor = computeAllInRate(maxMinor, chosen.structure.surcharges ?? KPLC_STANDARD_SURCHARGES);
                    update({ tariffMajor: Number((allInMinor / 100).toFixed(2)) });
                  }}
                >
                  <option value="">Custom or enter from bill</option>
                  {QUICK_KPLC_SCHEDULES.map(schedule => {
                    const maxMinor = Math.max(...schedule.structure.energyWindows.map(w => w.pricePerKwhMinor));
                    const allInMajor = computeAllInRate(maxMinor, schedule.structure.surcharges ?? KPLC_STANDARD_SURCHARGES) / 100;
                    return (
                      <option key={schedule.slug} value={schedule.slug}>
                        {schedule.customerClass} · KES {allInMajor.toFixed(2)}/kWh all-in
                      </option>
                    );
                  })}
                </select>
              </label>
              <NumberField
                label="Electricity price"
                suffix="KES/kWh"
                value={inputs.tariffMajor}
                step={0.5}
                blankWhenZero
                placeholder="From your bill"
                hint={getGlossaryHint("tariff")}
                onChange={v => update({ tariffMajor: v })}
              />
            </div>
            <p className={styles.note}>The battery is sized for essential load over the backup hours, at design end of life.</p>
          </section>

          {/* Change equipment: Sections B, C, D folded behind disclosure */}
          <details className={`ws-card ${styles.disclosureCard}`}>
            <summary className={styles.disclosureSummary}>
              <div className={styles.disclosureSummaryTitle}>
                <strong>Change equipment</strong>
                <span className={styles.summaryLine}>{equipmentSummaryLine}</span>
              </div>
            </summary>
            <div className={styles.disclosureContent}>
              {/* Inverter */}
              <div className={`ws-form ${styles.fields}`}>
                <label>
                  <span className="field-name">Inverter brand</span>
                  <select value={inputs.brand} onChange={e => update({ brand: e.target.value, inverterId: "", inverterUnits: 0 })}>
                    {brandOptions(catalog).map(brand => <option key={brand}>{brand}</option>)}
                  </select>
                </label>
                <label>
                  <span className="field-name">Voltage class</span>
                  <select value={inputs.inverterClass} onChange={e => update({ inverterClass: e.target.value as InverterClass, inverterId: "", inverterUnits: 0 })}>
                    {classOptions(catalog, inputs.brand).map(item => (
                      <option key={item} value={item}>{item === "Grid-Tied" ? "Grid-tied (no battery)" : `${item} battery`}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.wide}>
                  <span className="field-name">Inverter model</span>
                  <select value={inputs.inverterId} onChange={e => update({ inverterId: e.target.value, inverterUnits: 0 })}>
                    {inverters.map(item => (
                      <option key={item.id} value={item.id}>{item.model} · {num(item.ratedAcKw)} kW ({item.phase}) · {kes(item.price)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="field-name">Inverter units</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={inputs.inverterUnits || ""}
                    placeholder={inverter ? `Suggested: ${inputs.method === "direct" ? suggestedUnits(inputs, inverter) : sizing?.inverter.units ?? 1}` : ""}
                    onChange={e => update({ inverterUnits: Number.isFinite(e.target.valueAsNumber) ? Math.max(0, Math.round(e.target.valueAsNumber)) : 0 })}
                  />
                </label>
              </div>

              {/* PV Array */}
              <div className={`ws-form ${styles.fields}`}>
                <label className={styles.wide}>
                  <span className="field-name">Solar panel model</span>
                  <select value={inputs.panelId} onChange={e => update({ panelId: e.target.value })}>
                    {Array.from(new Set(panels.map(p => p.brand))).sort().map(brand => (
                      <optgroup key={brand} label={brand}>
                        {panels.filter(p => p.brand === brand).map(item => (
                          <option key={item.id} value={item.id}>{item.brand} {item.model} ({item.watts} W) · {kes(item.price)}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <NumberField
                  label="DC/AC ratio"
                  value={inputs.dcAcRatio}
                  min={0.8}
                  max={2}
                  step={0.05}
                  hint={getGlossaryHint("dcAcRatio")}
                  onChange={v => update({ dcAcRatio: v })}
                />
                <label>
                  <span className="field-name">Panels per string</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={inputs.panelsPerString || ""}
                    placeholder={sizing ? `Suggested: ${sizing.pv.panelsPerString}` : ""}
                    onChange={e => update({ panelsPerString: Number.isFinite(e.target.valueAsNumber) ? Math.max(0, Math.round(e.target.valueAsNumber)) : 0 })}
                  />
                </label>
              </div>

              {/* Battery */}
              {batteries.length === 0 ? (
                <p className={styles.note}>Grid-tied inverter: no battery in this configuration.</p>
              ) : (
                <div className={`ws-form ${styles.fields}`}>
                  <label className={styles.wide}>
                    <span className="field-name">Battery model</span>
                    <select value={inputs.batteryId ?? ""} onChange={e => update({ batteryId: e.target.value })}>
                      {Array.from(new Set(batteries.map(b => b.brand))).sort().map(brand => (
                        <optgroup key={brand} label={brand}>
                          {batteries.filter(b => b.brand === brand).map(item => (
                            <option key={item.id} value={item.id}>{item.brand} {item.model} · {num(item.moduleKwh, 2)} kWh · {kes(item.price)}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <NumberField
                    label="Depth of discharge"
                    suffix="%"
                    value={inputs.batteryDodPct}
                    min={50}
                    max={100}
                    hint={getGlossaryHint("depthOfDischarge")}
                    onChange={v => update({ batteryDodPct: v })}
                  />
                  <NumberField
                    label="Daytime load while sun is up"
                    suffix="kW"
                    value={inputs.daytimeLoadKw}
                    step={0.5}
                    hint="0 checks solar recharge alone."
                    onChange={v => update({ daytimeLoadKw: v })}
                  />
                </div>
              )}
            </div>
          </details>

          {/* Assumptions panel: folded behind disclosure */}
          <details className={`ws-card ${styles.disclosureCard}`}>
            <summary className={styles.disclosureSummary}>
              <div className={styles.disclosureSummaryTitle}>
                <strong>Assumptions</strong>
                <span className={styles.summaryLine}>Tariff rise (6%), specific yield (4.3), self-consumption (85%), VAT (16%)</span>
              </div>
            </summary>
            <div className={styles.disclosureContent}>
              <div className={`ws-form ${styles.fields}`}>
                <NumberField
                  label="Tariff rise (default 6%/year)"
                  suffix="%"
                  value={inputs.escalationPct}
                  max={30}
                  step={0.5}
                  onChange={v => update({ escalationPct: v })}
                />
                <NumberField
                  label="Specific yield (default 4.3)"
                  suffix="kWh/kWp/day"
                  value={inputs.yieldKwhPerKwpDay}
                  min={1}
                  max={8}
                  step={0.1}
                  hint={getGlossaryHint("specificYield")}
                  onChange={v => update({ yieldKwhPerKwpDay: v })}
                />
                <NumberField
                  label="Self-consumption (default 85%)"
                  suffix="%"
                  value={inputs.selfUsePct}
                  max={100}
                  step={5}
                  hint={getGlossaryHint("selfConsumption")}
                  onChange={v => update({ selfUsePct: v })}
                />
                <NumberField
                  label="VAT on quotation (default 16%)"
                  suffix="%"
                  value={inputs.vatPct}
                  max={100}
                  onChange={v => update({ vatPct: v })}
                />
                <div className={styles.wide}>
                  <Toggle
                    label="Include generator integration"
                    checked={inputs.hasGenerator}
                    onChange={v => update({ hasGenerator: v })}
                  />
                </div>
              </div>
            </div>
          </details>
        </div>

        <div className={styles.results}>
          {"error" in result ? (
            <section className="ws-card" role="alert">
              <h2 className={styles.cardTitle}>This combination cannot be built</h2>
              <p>{result.error}</p>
              <p className={styles.note}>Change the model, the number of units or the load.</p>
            </section>
          ) : sizing && (
            <>
              {/* Grouped quotation first */}
              <section className="ws-card" aria-labelledby="qs-quotation">
                <h2 id="qs-quotation" className={styles.cardTitle}>Quotation summary</h2>

                {/* Show problems, hide passes */}
                {failedChecks.length > 0 && (
                  <div className={styles.problemNotice} role="alert">
                    <strong>{failedChecks.length} engineering check{failedChecks.length === 1 ? "" : "s"} need attention:</strong>
                    <ul>
                      {failedChecks.map(check => <li key={check.message}>{check.message}</li>)}
                    </ul>
                  </div>
                )}
                {passedChecks.length > 0 && (
                  <p className={styles.passedChecksLine}>
                    ✓ {passedChecks.length} engineering checks passed
                  </p>
                )}

                <table className={styles.quoteTable}>
                  <thead>
                    <tr>
                      <th scope="col">Component</th>
                      <th scope="col">Specification</th>
                      <th scope="col" className={styles.colAmount}>Amount (KES)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quoteGroups.map(item => (
                      <tr key={item.id}>
                        <td><strong>{item.name}</strong></td>
                        <td className={styles.quoteDetail}>{item.detail}</td>
                        <td className={styles.colAmount}>{kes(item.amount)}</td>
                      </tr>
                    ))}
                    <tr className={styles.totalRow}>
                      <td colSpan={2}><strong>Total installed cost (incl. VAT)</strong></td>
                      <td className={styles.colAmount}><strong>{kes(sizing.cost.total)}</strong></td>
                    </tr>
                  </tbody>
                </table>

                {/* Full quotation & engineering detail behind disclosure */}
                <details className={styles.fullQuoteDisclosure}>
                  <summary>Show full quotation and engineering details</summary>
                  <BomDetails sizing={sizing} />
                </details>
              </section>

              {/* Savings and payback */}
              {savings && (
                <section className="ws-card" aria-labelledby="qs-savings">
                  <h2 id="qs-savings" className={styles.cardTitle}>Savings and payback (25 years)</h2>
                  <dl className={styles.savings}>
                    <div>
                      <dt>Year-1 net savings</dt>
                      <dd>{kes(savings.year1)}</dd>
                    </div>
                    <div>
                      <dt>Estimated payback</dt>
                      <dd>{savings.paybackYears === null ? "Over 25 years" : `${num(savings.paybackYears)} years`}</dd>
                    </div>
                    <div>
                      <dt>IRR</dt>
                      <dd>{savings.irr === null ? "Not reached" : `${num(savings.irr * 100)}%`}</dd>
                    </div>
                    <div>
                      <dt>25-year net savings</dt>
                      <dd>{kes(savings.netSavings)}</dd>
                    </div>
                  </dl>
                  <p className={styles.note}>
                    Quick estimate: {num(inputs.yieldKwhPerKwpDay)} kWh/kWp/day, {inputs.selfUsePct}% used on site, 0.5% panel degradation a year, maintenance at 1.5% of cost rising 5% a year{battery?.product ? " and one battery replacement at 60% of the storage cost" : ""}. The full calculation replaces it with an hourly model of the site.
                  </p>
                </section>
              )}

              {/* Save and continue to full assessment */}
              <section className="ws-card" aria-labelledby="qs-save">
                <h2 id="qs-save" className={styles.cardTitle}>Save and make the proposal</h2>
                {projects.length === 0 ? (
                  <div className={styles.createProjectCard}>
                    <p className={styles.createProjectText}>
                      Add a project with solar, grid or EV charging first to save this sizing and generate client proposals.
                    </p>
                    <div className={styles.createProjectActions}>
                      <Link className="primary-button" href="/workspace/projects?new=1">
                        Create a project <span aria-hidden="true">→</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className={`ws-form ${styles.fields}`}>
                    <label className={styles.wide}>
                      <span className="field-name">Project</span>
                      <select value={projectId} onChange={e => setProjectId(e.target.value)}>
                        {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    </label>
                    <button
                      type="button"
                      className={`primary-button ${styles.wide}`}
                      disabled={handoff.busy}
                      aria-busy={handoff.busy}
                      onClick={continueToSave}
                    >
                      {handoff.busy ? "Opening..." : getLevelInfo(2).nextStepLabel}
                    </button>
                    {handoff.error && <p className={`${styles.wide} auth-error`} role="alert">{handoff.error}</p>}
                  </div>
                )}
                <p className={styles.note}>
                  Opens this sizing in the assessment&apos;s final step. Add the tariff evidence there and run the full calculation to produce the proposal.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
}
