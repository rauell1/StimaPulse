import { resultWarning } from "../result-warning";
import { ResultSummary } from "./result-summary";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import { formatMoneyMinor } from "@/lib/format";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { BatteryHealthView } from "./battery-health-view";
import styles from "./results-dashboard.module.css";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const energy = (value: number) => `${value.toLocaleString("en", { maximumFractionDigits: 1 })} kWh`;

export function ResultsDashboard({ inputs, outputs }: { inputs: PreviewInputs; outputs: PreviewResult }) {
  const d = outputs.dispatch, f = outputs.financial;
  const annual = outputs.annual;
  const market = SUPPORTED_MARKETS.find(m => m.currency === inputs.site.currency);
  const money = (value: number) => formatMoneyMinor(value, inputs.site.currency, market?.minorUnitExponent ?? 2, market?.countryCode);
  const charge = outputs.hours.reduce((sum, h) => sum + Math.max(0, h.batteryKw), 0);
  const discharge = outputs.hours.reduce((sum, h) => sum + Math.max(0, -h.batteryKw), 0);
  const importCost = Math.round(outputs.hours.reduce((sum, h) => sum + h.gridImportKw * h.priceMinorPerKwh, 0));
  const generatorCost = Math.round(outputs.hours.reduce((sum, h) => sum + h.generatorKw * (inputs.generator?.litersPerKwh ?? 0) * (inputs.generator?.fuelCostPerLMinor ?? 0), 0));
  const settlementBenefit = importCost + generatorCost - f.systemCostDayMinor;
  const chartMonths = annual?.months ?? [];
  const max = Math.max(1, ...chartMonths.flatMap(m => [m.solarKwh, m.loadKwh + m.evKwh, m.gridImportKwh, m.gridExportKwh]));
  const bar = (value: number) => 180 * value / max;
  const node = (label: string, value: number) => <div className={styles.node}><span>{label}</span><strong>{energy(value)}</strong></div>;
  return <section className={styles.dashboard} aria-label="Visual results dashboard">
    <ResultSummary inputs={inputs} outputs={outputs} />
    {outputs.warnings.length > 0 && <section aria-label="Things to check"><h3>Things to check before you decide</h3><ul>{outputs.warnings.map(warning => <li key={warning.code}>{resultWarning(warning, inputs, outputs)}</li>)}</ul></section>}
    {d.unservedKwhDay > 0 && !outputs.warnings.some(warning => warning.code === "unserved-demand") && <p role="status">This system cannot supply all your electricity needs on the modelled day. Review the power needs and equipment before proceeding.</p>}
    <details className="simple-disclosure">
    <summary>View system and calculation details</summary>
    <h3>Your equipment</h3>
    <dl className={styles.cards}>
      <div><dt>Solar array</dt><dd>{inputs.pv.dcKwp.toFixed(1)} kWp</dd></div>
      <div><dt>Inverter</dt><dd>{inputs.inverter.acKw.toFixed(1)} kW AC</dd></div>
      <div><dt>Usable battery</dt><dd>{inputs.battery.usableKwh.toFixed(1)} kWh</dd></div>
      <div><dt>{annual ? "Annual demand including EV" : "Representative daily demand"}</dt><dd>{energy(annual ? annual.annual.loadKwh + annual.annual.evKwh : d.loadKwhDay + d.evKwhDay)}</dd></div>
    </dl>
    <h3>Where energy moves</h3>
    <p className={styles.note}>Representative day, kWh at the AC bus. Arrows show direction, not proportional quantities. Storage losses and changes in stored energy occur inside the battery.</p>
    <div className={styles.flow}>
      <div className={styles.stack}>{node("Solar generation", d.solarKwhDay)}{node("Grid import", d.gridImportKwhDay)}{node("Generator", d.generatorKwhDay)}{node("Battery discharge", discharge)}</div>
      <span className={styles.arrow} aria-hidden="true">→</span><div className={styles.bus}>Site electrical bus</div><span className={styles.arrow} aria-hidden="true">→</span>
      <div className={styles.stack}>{node("Served demand including EV", Math.max(0, d.loadKwhDay + d.evKwhDay - d.unservedKwhDay))}{node("Battery charging", charge)}{node("Grid export", d.gridExportKwhDay)}{node("Curtailment", d.curtailedKwhDay)}</div>
    </div>
    <p className={styles.note}>Unserved energy: {energy(d.unservedKwhDay)}. Battery operating limits: {inputs.battery.maxChargeKw.toFixed(1)} kW charge / {inputs.battery.maxDischargeKw.toFixed(1)} kW discharge. Observed model SOC: {(d.minSocFrac * 100).toFixed(0)} to {(d.maxSocFrac * 100).toFixed(0)}%.</p>
    <h3>Seasonal energy performance</h3>
    {chartMonths.length ? <>
      <p className={styles.legend}>{[["#1c6451", "Solar AC"], ["#465c80", "Demand + EV"], ["#a35d24", "Grid import"], ["#8655a0", "Grid export"]].map(([color, label]) => <span key={label}><i className={styles.key} style={{ background: color }} />{label}</span>)}</p>
      <div className={styles.scroll}><svg className={styles.chart} viewBox="0 0 780 240" role="img" aria-label="Monthly solar, demand, grid imports and exports in kilowatt-hours. Exact values follow in the monthly energy table.">
        {[0, .5, 1].map(t => <g key={t}><line x1="55" x2="775" y1={200 - 180 * t} y2={200 - 180 * t} stroke="#d5dfda" /><text x="50" y={204 - 180 * t} textAnchor="end" fontSize="10" fill="currentColor">{Math.round(max * t)}</text></g>)}
        {chartMonths.map(m => <g key={m.month}>{[m.solarKwh, m.loadKwh + m.evKwh, m.gridImportKwh, m.gridExportKwh].map((value, i) => <rect key={i} x={62 + (m.month - 1) * 59 + i * 11} y={200 - bar(value)} width="9" height={bar(value)} fill={["#1c6451", "#465c80", "#a35d24", "#8655a0"][i]}><title>{`${months[m.month - 1]}: ${energy(value)}`}</title></rect>)}<text x={82 + (m.month - 1) * 59} y="220" textAnchor="middle" fontSize="11" fill="currentColor">{months[m.month - 1]}</text></g>)}
      </svg></div><p className={styles.note}>Solar is inverter AC output before battery losses. The monthly energy table below contains the exact values. Weather basis: {outputs.annual?.metadata.provenance.weatherSource ?? inputs.solarResource.source}.</p>
    </> : <p>Monthly results are unavailable for this older run. Run a new assessment to produce an annual chart.</p>}
    {inputs.battery.usableKwh > 0 && <BatteryHealthView inputs={inputs} outputs={outputs} />}
    <h3>How the savings are calculated</h3>
    <table className={styles.money}><caption>Representative-day operating cash flow</caption><tbody>
      <tr><th>Baseline energy cost without the system</th><td>{money(f.baselineCostDayMinor)}</td></tr>
      <tr><th>System grid purchases before export settlement</th><td>{money(importCost)}</td></tr>
      <tr><th>System generator fuel</th><td>{money(generatorCost)}</td></tr>
      <tr><th>Export settlement benefit (deducted)</th><td>{money(settlementBenefit)}</td></tr>
      <tr><th>Net system energy cost</th><td>{money(f.systemCostDayMinor)}</td></tr>
      <tr><th>Daily operating saving: baseline minus system</th><td>{money(f.savingsDayMinor)}</td></tr>
    </tbody></table>
    <p className={styles.note}>{inputs.tariff.netting === "net-metering" ? "Net-metering benefit includes import offsets and any surplus credit; it is not all cash revenue." : "Feed-in credits use the configured export tariff."} Tariff evidence: {inputs.tariff.source}, version {inputs.tariff.version}.{inputs.site.countryCode === "KE" ? " Kenya sites model gazetted EPRA energy rates and pass-through surcharges (FCC 3.51 KES/kWh, FERFA, INFA, REP, and 16% VAT)." : ""} Daily settlement is an illustration, not an annual bill.</p>
    <dl className={styles.cards}><div><dt>Initial investment</dt><dd>{money(inputs.financial.capexMinor)}</dd></div><div><dt>Annual maintenance, year one</dt><dd>{money(inputs.financial.omPerYearMinor)}</dd></div><div><dt>Modelled first-year saving</dt><dd>{money(f.savingsYear1Minor)}</dd></div></dl>
    <p className={styles.note}>First-year saving is before maintenance and replacements. Lifetime investment metrics account for these costs. {inputs.financial.replacements.length ? inputs.financial.replacements.map(r => `Year ${r.year}: ${money(r.costMinor)}`).join("; ") : "No replacement costs are scheduled in this run."} Changing export permission requires a new dispatch assessment; removing revenue alone would not model curtailment or battery operation correctly. Settlement benefit includes minor-unit rounding adjustments.</p>
    {((f.co2AvoidedKgYear !== null && f.co2AvoidedKgYear > 0) || (f.dieselDisplacedLitersYear !== null && f.dieselDisplacedLitersYear !== undefined && f.dieselDisplacedLitersYear > 0)) && (
      <>
        <h3>Environmental impact</h3>
        <dl className={styles.cards}>
          {f.co2AvoidedKgYear !== null && f.co2AvoidedKgYear > 0 && (
            <div><dt>Avoided CO₂ emissions</dt><dd>{(f.co2AvoidedKgYear / 1000).toFixed(1)} t/yr</dd></div>
          )}
          {f.dieselDisplacedLitersYear !== null && f.dieselDisplacedLitersYear !== undefined && f.dieselDisplacedLitersYear > 0 && (
            <div><dt>Diesel fuel displaced</dt><dd>{Math.round(f.dieselDisplacedLitersYear).toLocaleString()} L/yr</dd></div>
          )}
          {d.renewableFrac !== null && (
            <div><dt>Renewable share</dt><dd>{(d.renewableFrac * 100).toFixed(0)}%</dd></div>
          )}
        </dl>
      </>
    )}
    </details>
  </section>;
}
