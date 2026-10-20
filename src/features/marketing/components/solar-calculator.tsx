"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { ESTIMATE_ASSUMPTIONS, EV_TYPES, estimateSolar, kwhFromBill, type EvTypeId, type TariffRates } from "../solar-estimate";
import { COUNTIES } from "../counties";
import styles from "../public.module.css";
import { trackConversion } from "@/features/privacy-consent/engine/track-conversion";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const kes = (value: number) => `KES ${Math.round(value).toLocaleString("en-KE")}`;
const num = (value: number, digits = 0) => value.toLocaleString("en-KE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const parse = (value: string) => { const n = Number(value.replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className={styles.calcField}><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>;
}

/** Interactive first-look estimate; the server page supplies reviewed tariff rates and the market's monthly solar resource. */
/** Starting values, so a business-focused page can open with a typical business bill and load instead of a household's. */
export interface CalculatorStart { bill?: string; daytimeShare?: number; essentialKw?: string; backupHours?: string; countySlug?: string }

export function SolarCalculator({ tariffs, defaultTariff, monthlyPeakSunHours, resourceLabel = "Kenya's average monthly solar resource", heading = "Estimate your system", start = {} }: {
  tariffs: readonly TariffRates[]; defaultTariff: string; monthlyPeakSunHours: readonly number[];
  start?: CalculatorStart;
  /** Names the solar data behind the estimate in the footnote, e.g. a county's modelled resource. */
  resourceLabel?: string; heading?: string;
}) {
  const [inputMode, setInputMode] = useState<"bill" | "kwh">("bill");
  const [bill, setBill] = useState(start.bill ?? "15000");
  const [kwh, setKwh] = useState("500");
  const [tariffSlug, setTariffSlug] = useState(defaultTariff);
  const [countySlug, setCountySlug] = useState(start.countySlug ?? "");
  const [daytimeShare, setDaytimeShare] = useState(start.daytimeShare ?? 50);
  const [essentialKw, setEssentialKw] = useState(start.essentialKw ?? "1.5");
  const [backupHours, setBackupHours] = useState(start.backupHours ?? "4");
  const [evType, setEvType] = useState<EvTypeId>("car");
  const [evCount, setEvCount] = useState("0");
  const [evKm, setEvKm] = useState("50");
  const [evDaytime, setEvDaytime] = useState(true);
  const [coverage, setCoverage] = useState(100);
  const [quote, setQuote] = useState("");
  const resultsId = useId();
  const form = useRef<HTMLFormElement>(null);
  const used = useRef(false);
  const results = useRef<HTMLDivElement>(null);
  // On a stacked layout the results sit below the whole form, so a summary bar follows the inputs until they come into view.
  const [summaryVisible, setSummaryVisible] = useState(false);
  useEffect(() => {
    if (!form.current || !results.current || typeof IntersectionObserver === "undefined") return;
    const inView = new Map<Element, boolean>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) inView.set(entry.target, entry.isIntersecting);
      setSummaryVisible(Boolean(inView.get(form.current!)) && !inView.get(results.current!));
    });
    observer.observe(form.current);
    observer.observe(results.current);
    return () => observer.disconnect();
  }, []);

  const rates = tariffs.find(t => t.slug === tariffSlug) ?? tariffs[0];
  const monthlyKwh = inputMode === "bill" ? kwhFromBill(parse(bill), rates) : parse(kwh);
  const estimate = useMemo(() => estimateSolar({
    monthlyKwh, daytimeSharePct: daytimeShare, essentialKw: parse(essentialKw), backupHours: parse(backupHours),
    evType, evCount: parse(evCount), evDailyKm: parse(evKm), evChargesInDaytime: evDaytime, coveragePct: coverage,
    quotedPriceKes: quote.trim() ? parse(quote) : undefined,
  }, rates, monthlyPeakSunHours), [monthlyKwh, daytimeShare, essentialKw, backupHours, evType, evCount, evKm, evDaytime, coverage, quote, rates, monthlyPeakSunHours]);

  const peakMonth = Math.max(...estimate.months.map(m => m.generationKwh), estimate.dailyUseKwh * 31, 1);
  const lowest = estimate.months.reduce((low, m) => m.generationKwh < low.generationKwh ? m : low, estimate.months[0]);
  const highest = estimate.months.reduce((high, m) => m.generationKwh > high.generationKwh ? m : high, estimate.months[0]);
  const monthlyUse = estimate.dailyUseKwh * 365 / 12;
  const hasLoad = estimate.dailyUseKwh > 0;
  const selectedCounty = countySlug ? COUNTIES.find(c => c.slug === countySlug) : undefined;
  const benchmarkTurnkeyKes = Math.round(estimate.pvKwp * 115_000 + estimate.batteryUsableKwh * 52_000);
  const benchmarkPayback = benchmarkTurnkeyKes > 0 && estimate.annualSavingsKes > 0 ? benchmarkTurnkeyKes / estimate.annualSavingsKes : null;
  const summaryPayback = estimate.paybackYears !== null ? `${num(estimate.paybackYears, 1)} yr payback` : benchmarkPayback !== null ? `~${num(benchmarkPayback, 1)} yr payback` : null;

  const quickQuoteQuery = new URLSearchParams();
  const targetKw = Math.max(1, Math.min(1000, Math.round(estimate.inverterKw || estimate.pvKwp || 5)));
  quickQuoteQuery.set("kw", String(targetKw));
  const backupNum = Math.max(0, Math.min(48, Math.round(parse(backupHours) || 0)));
  if (backupNum > 0) quickQuoteQuery.set("backup", String(backupNum));
  if (rates?.averageMinor && rates.averageMinor > 0) {
    quickQuoteQuery.set("tariff", String(Number((rates.averageMinor / 100).toFixed(1))));
  }
  const quickQuoteHref = `/workspace/quick-sizing?${quickQuoteQuery.toString()}`;

  return <section className={`${styles.calculator} shell`} aria-labelledby="calculator-heading">
    <h2 id="calculator-heading">{heading}</h2>
    <div className={styles.calcLayout}>
      <form ref={form} className={styles.calcForm} onSubmit={event => event.preventDefault()} onInput={() => { if (!used.current) { used.current = true; trackConversion("calculator_used"); } }} aria-describedby="calculator-note">
        <fieldset>
          <legend>Your electricity use</legend>
          <div className={styles.calcToggle} role="radiogroup" aria-label="Enter use as">
            <button type="button" role="radio" aria-checked={inputMode === "bill"} onClick={() => setInputMode("bill")}>Monthly bill</button>
            <button type="button" role="radio" aria-checked={inputMode === "kwh"} onClick={() => setInputMode("kwh")}>Monthly kWh</button>
          </div>
          {inputMode === "bill"
            ? <Field label="Average monthly KPLC bill (KES)" hint={`About ${num(monthlyKwh)} kWh a month at ${kes(rates.averageMinor / 100)}/kWh all-in.`}>{id => <input id={id} inputMode="decimal" value={bill} onChange={e => setBill(e.target.value)} />}</Field>
            : <Field label="Average monthly use (kWh)" hint="Shown on your bill as units consumed.">{id => <input id={id} inputMode="decimal" value={kwh} onChange={e => setKwh(e.target.value)} />}</Field>}
          <Field label="Tariff class">{id => <select id={id} value={rates.slug} onChange={e => setTariffSlug(e.target.value)}>{tariffs.map(t => <option key={t.slug} value={t.slug}>{t.label}</option>)}</select>}</Field>
          <Field label="Kenyan county (optional)" hint="Select your county to view its local solar resource and weather profile.">
            {id => (
              <>
                <select id={id} value={countySlug} onChange={e => setCountySlug(e.target.value)}>
                  <option value="">Kenya national average</option>
                  {COUNTIES.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
                {selectedCounty && (
                  <span className={styles.countyTip}>
                    Planning in {selectedCounty.name}? <Link href={`/solar/${selectedCounty.slug}`}>View local {selectedCounty.town} solar resource guide →</Link>
                  </span>
                )}
              </>
            )}
          </Field>
          <Field label={`Use during daylight (6am to 6pm): ${daytimeShare}%`} hint="Homes are often 30 to 50%, offices, shops and schools 60 to 80%.">{id => <input id={id} type="range" min={0} max={100} step={5} value={daytimeShare} onChange={e => setDaytimeShare(Number(e.target.value))} />}</Field>
        </fieldset>
        <fieldset>
          <legend>Backup during outages</legend>
          <div className={styles.calcPair}>
            <Field label="Essential load (kW)" hint="Lights, sockets, fridge, router. 0 for no battery.">{id => <input id={id} inputMode="decimal" value={essentialKw} onChange={e => setEssentialKw(e.target.value)} />}</Field>
            <Field label="Backup hours">{id => <input id={id} inputMode="decimal" value={backupHours} onChange={e => setBackupHours(e.target.value)} />}</Field>
          </div>
        </fieldset>
        <details className={styles.calcMore}>
          <summary>More options <span>EV charging, solar coverage and a supplier quote</span></summary>
          <fieldset>
            <legend>EV charging</legend>
            <Field label="Vehicle type">{id => <select id={id} value={evType} onChange={e => setEvType(e.target.value as EvTypeId)}>{EV_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select>}</Field>
            <div className={styles.calcPair}>
              <Field label="Number of vehicles">{id => <input id={id} inputMode="numeric" value={evCount} onChange={e => setEvCount(e.target.value)} />}</Field>
              <Field label="Km per vehicle per day">{id => <input id={id} inputMode="decimal" value={evKm} onChange={e => setEvKm(e.target.value)} />}</Field>
            </div>
            <div className={styles.calcToggle} role="radiogroup" aria-label="Charging time">
              <button type="button" role="radio" aria-checked={evDaytime} onClick={() => setEvDaytime(true)}>Charges by day</button>
              <button type="button" role="radio" aria-checked={!evDaytime} onClick={() => setEvDaytime(false)}>Charges at night</button>
            </div>
          </fieldset>
          <fieldset>
            <legend>Targets</legend>
            <Field label={`Cover ${coverage}% of the use solar can serve`}>{id => <input id={id} type="range" min={20} max={100} step={5} value={coverage} onChange={e => setCoverage(Number(e.target.value))} />}</Field>
            <Field label="Supplier quote, optional (KES)" hint="Enter a total installed price to see simple payback.">
              {id => (
                <>
                  <input id={id} inputMode="decimal" placeholder="e.g. 850000" value={quote} onChange={e => setQuote(e.target.value)} />
                  {benchmarkTurnkeyKes > 0 && !quote.trim() && (
                    <button
                      type="button"
                      className={styles.quoteBenchmarkButton}
                      onClick={() => setQuote(String(benchmarkTurnkeyKes))}
                    >
                      Use market benchmark (~{kes(benchmarkTurnkeyKes)})
                    </button>
                  )}
                </>
              )}
            </Field>
          </fieldset>
        </details>
      </form>

      <div ref={results} id={resultsId} className={styles.calcResults} aria-live="polite">
        {!hasLoad ? <p className={styles.calcEmpty}>Enter a bill, monthly use or EV charging to see an estimate.</p> : <>
          <dl className={styles.calcStats}>
            <div><dt>Solar array</dt><dd>{num(estimate.pvKwp, 2)} kWp</dd><small>{estimate.panelCount} × {ESTIMATE_ASSUMPTIONS.panelWatts} W panels, about {num(estimate.roofAreaM2)} m² of roof</small></div>
            <div><dt>Inverter</dt><dd>{estimate.inverterKw ? `${estimate.inverterKw} kW` : "None"}</dd><small>{estimate.batteryUsableKwh > 0 ? "Hybrid, with battery" : "Grid-tied"}</small></div>
            <div><dt>Battery</dt><dd>{estimate.batteryUsableKwh > 0 ? `${num(estimate.batteryUsableKwh, 1)} kWh usable` : "None"}</dd><small>{estimate.batteryUsableKwh > 0 ? `About ${num(estimate.batteryNominalKwh, 1)} kWh nominal lithium (LiFePO₄)` : "Add essential load for backup"}</small></div>
            <div><dt>Estimated savings</dt><dd>{kes(estimate.annualSavingsKes / 12)}/month</dd><small>{num(estimate.billOffsetPct)}% of energy charges, {kes(estimate.annualSavingsKes)} a year</small></div>
            <div><dt>Solar generation</dt><dd>{num(estimate.annualGenerationKwh)} kWh/year</dd><small>{num(estimate.annualUsedKwh)} kWh used on site</small></div>
            <div>
              <dt>Simple payback</dt>
              <dd>{estimate.paybackYears !== null ? `${num(estimate.paybackYears, 1)} years` : "Add a quote"}</dd>
              <small>
                {estimate.paybackYears !== null
                  ? (estimate.evDailyKwh > 0 ? `Includes ${num(estimate.evDailyKwh, 1)} kWh/day of EV charging` : "Before financing and maintenance")
                  : benchmarkPayback !== null
                    ? `~${num(benchmarkPayback, 1)} yrs with typical turnkey cost (~${kes(benchmarkTurnkeyKes)})`
                    : "Before financing and maintenance"}
              </small>
            </div>
          </dl>
          <figure className={styles.calcChart}>
            <figcaption>Monthly solar generation against your monthly use ({num(monthlyUse)} kWh)</figcaption>
            <div className={styles.calcBars} role="img" aria-label={`Solar generation ranges from ${num(lowest.generationKwh)} kWh in ${MONTHS[lowest.month - 1]} to ${num(highest.generationKwh)} kWh in ${MONTHS[highest.month - 1]}, against ${num(monthlyUse)} kWh of monthly use.`}>
              {/* Bars and the use line are SVG geometry in percentages, so the chart needs no inline style. */}
              <svg className={styles.calcUseLine} aria-hidden="true">
                <line x1="0" x2="100%" y1={`${100 - monthlyUse / peakMonth * 100}%`} y2={`${100 - monthlyUse / peakMonth * 100}%`} />
                <svg x="0" y={`${100 - monthlyUse / peakMonth * 100}%`} overflow="visible"><rect x="0" y="-10" width="52" height="15" rx="4" /><text x="6" y="1">Your use</text></svg>
              </svg>
              {estimate.months.map(m => <span key={m.month} className={styles.calcBar} title={`${MONTHS[m.month - 1]}: ${num(m.generationKwh)} kWh generated, ${num(m.usedKwh)} kWh used, ${kes(m.savingsKes)} saved`}><svg aria-hidden="true"><rect x="0" y={`${100 - Math.max(m.generationKwh / peakMonth * 100, 1.5)}%`} width="100%" height="100%" rx="4" /></svg></span>)}
            </div>
            <div className={styles.calcAxis} aria-hidden="true">{MONTHS.map(month => <span key={month}>{month.slice(0, 1)}</span>)}</div>
            <details><summary>Show monthly table</summary><div className={styles.tableScroll}><table>
              <thead><tr><th scope="col">Month</th><th scope="col">Generated (kWh)</th><th scope="col">Used on site (kWh)</th><th scope="col">Savings</th></tr></thead>
              <tbody>{estimate.months.map(m => <tr key={m.month}><th scope="row">{MONTHS[m.month - 1]}</th><td>{num(m.generationKwh)}</td><td>{num(m.usedKwh)}</td><td>{kes(m.savingsKes)}</td></tr>)}</tbody>
            </table></div></details>
          </figure>
          <div className={styles.calcNext}>
            <div>
              <strong>Want more than an estimate?</strong>
              <p>See the exact equipment and a budget price on one screen, or run a full assessment for a report you can share. Both need a free account.</p>
            </div>
            <div className={styles.calcNextActions}>
              <Link className="primary-button" href={quickQuoteHref}>Get a quick quote <span aria-hidden="true">→</span></Link>
              <Link className={styles.calcNextSecondary} href="/workspace/plan">Full assessment <span aria-hidden="true">→</span></Link>
            </div>
          </div>
        </>}
        <p id="calculator-note" className={styles.calcNote}>Estimate only. It uses {resourceLabel}, a {Math.round(ESTIMATE_ASSUMPTIONS.performanceRatio * 100)}% performance ratio and reviewed KPLC all-in energy rates. Fixed and demand charges, shading, export credit and tariff changes are not included.</p>
      </div>
    </div>
    {hasLoad && summaryVisible && <a className={styles.calcSummary} data-calc-summary href={`#${resultsId}`}>
      <span><strong>{num(estimate.pvKwp, 1)} kWp</strong> · {kes(estimate.annualSavingsKes / 12)}/month saved{summaryPayback && <> · {summaryPayback}</>}</span>
      <span className={styles.calcSummaryAction}>See estimate <span aria-hidden="true">↓</span></span>
    </a>}
  </section>;
}
