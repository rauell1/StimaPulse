"use client";

import { useState } from "react";
import { runAnnualSimulation } from "@/domain/annual-engine";
import {
  parseReferenceMonths,
  compareReference,
  auditEngineeringAssumptions,
  type EngineeringAssumptions,
} from "@/domain/reference-validation";
import styles from "./engineering-evidence.module.css";

const initial: EngineeringAssumptions = {
  nominalKwh: 0,
  usableKwh: 0,
  minSocPercent: 0,
  maxSocPercent: 100,
  voltage: 0,
  ampHours: 0,
  chargeKw: 0,
  dischargeKw: 0,
  productionYear: 1,
  financialYears: 25,
  carbonYears: 25,
  pvDegradationPercent: 0,
  financialDegradationPercent: 0,
  carbonDegradationPercent: 0,
  exportAllowed: false,
  exportKwh: 0,
  exportRate: 0,
  exportEvidence: "",
};

interface FieldMeta {
  key: keyof EngineeringAssumptions;
  label: string;
  step?: number | string;
  min?: number;
  max?: number;
}

const BATTERY_FIELDS: FieldMeta[] = [
  { key: "nominalKwh", label: "Nominal battery (kWh)", step: 0.1, min: 0 },
  { key: "usableKwh", label: "Usable battery (kWh)", step: 0.1, min: 0 },
  { key: "voltage", label: "Battery voltage (V)", step: 1, min: 0 },
  { key: "ampHours", label: "Battery capacity (Ah)", step: 1, min: 0 },
  { key: "minSocPercent", label: "Minimum SOC (%)", step: 1, min: 0, max: 100 },
  { key: "maxSocPercent", label: "Maximum SOC (%)", step: 1, min: 0, max: 100 },
  { key: "chargeKw", label: "Maximum charge (kW)", step: 0.1, min: 0 },
  { key: "dischargeKw", label: "Maximum discharge (kW)", step: 0.1, min: 0 },
];

const LIFETIME_FIELDS: FieldMeta[] = [
  { key: "pvDegradationPercent", label: "PV degradation (%/year)", step: 0.05, min: 0 },
  { key: "financialYears", label: "Financial lifetime (years)", step: 1, min: 1 },
  { key: "carbonYears", label: "Carbon lifetime (years)", step: 1, min: 1 },
  { key: "financialDegradationPercent", label: "Financial degradation (%/year)", step: 0.05, min: 0 },
  { key: "carbonDegradationPercent", label: "Carbon degradation (%/year)", step: 0.05, min: 0 },
  { key: "productionYear", label: "Production modelling year", step: 1, min: 1 },
];

const EXPORT_FIELDS: FieldMeta[] = [
  { key: "exportKwh", label: "Reference export (kWh/year)", step: 1, min: 0 },
  { key: "exportRate", label: "Export tariff (currency/kWh)", step: 0.1, min: 0 },
];

export function EngineeringEvidence() {
  const [inputs, setInputs] = useState("");
  const [reference, setReference] = useState("");
  const [source, setSource] = useState("");
  const [matched, setMatched] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof compareReference> | null>(null);
  const [error, setError] = useState("");
  const [assumptions, setAssumptions] = useState<EngineeringAssumptions>(initial);

  let warnings: string[] = [];
  try {
    warnings = auditEngineeringAssumptions(assumptions);
  } catch (e) {
    warnings = [e instanceof Error ? e.message : "Invalid assumptions"];
  }

  const handleNumChange = (key: keyof EngineeringAssumptions, val: string) => {
    setAssumptions((prev) => ({
      ...prev,
      [key]: val === "" ? NaN : Number(val),
    }));
  };

  const handleRunComparison = () => {
    setError("");
    setResult(null);
    try {
      if (inputs.length > 10_000_000) throw new Error("Input exceeds 10 MB.");
      const months = parseReferenceMonths(reference);
      const simulation = runAnnualSimulation(JSON.parse(inputs));
      setResult(compareReference(simulation.months, months));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Comparison failed");
    }
  };

  return (
    <section className={styles.evidenceCard} aria-label="Engineering evidence and reference comparison">
      <div className={styles.cardHead}>
        <h2>Engineering evidence review</h2>
        <div style={{ fontSize: "0.9375rem", lineHeight: "1.6", color: "var(--muted)", maxWidth: "850px" }}>
          <p style={{ marginBottom: "12px" }}>
            This section is a <strong>technical auditing sandbox</strong> built for solar engineers to verify the underlying math and independently assess whether StimaPulse is accurate enough for their use case. Because this is a safe, client-side sandbox, <em>any changes you make here stay in your browser and will never alter or break your saved client proposal</em>.
          </p>
          <ul style={{ listStyleType: "disc", paddingLeft: "24px", display: "flex", flexDirection: "column", gap: "8px" }}>
            <li><strong>Granular Transparency:</strong> Audit and stress-test the raw physics variables (like minimum state of charge or degradation rates) that are normally abstracted away by the Auto-size features.</li>
            <li><strong>Third-Party Verification:</strong> Cross-check StimaPulse&apos;s dispatch results against established tools. Paste a CSV report from PVsyst or HOMER below to run a month-by-month arithmetic comparison.</li>
          </ul>
        </div>
      </div>

      <details className={styles.disclosure} open>
        <summary className={styles.disclosureSummary}>
          <span>Battery and Modelling Assumptions</span>
          <small>Storage, degradation, lifetime parameters, and grid export policy</small>
        </summary>
        <div className={styles.disclosureBody}>
          <div className={styles.sectionGroup}>
            <h3 className={styles.groupHeading}>Battery Storage Parameters</h3>
            <div className={styles.fieldsGrid}>
              {BATTERY_FIELDS.map((f) => (
                <div key={f.key} className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor={`assump-${f.key}`}>
                    {f.label}
                  </label>
                  <input
                    id={`assump-${f.key}`}
                    className={styles.fieldInput}
                    type="number"
                    step={f.step}
                    min={f.min}
                    max={f.max}
                    value={isNaN(assumptions[f.key] as number) ? "" : (assumptions[f.key] as number)}
                    onChange={(e) => handleNumChange(f.key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className={styles.sectionGroup}>
            <h3 className={styles.groupHeading}>Degradation and Lifetimes</h3>
            <div className={styles.fieldsGrid}>
              {LIFETIME_FIELDS.map((f) => (
                <div key={f.key} className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor={`assump-${f.key}`}>
                    {f.label}
                  </label>
                  <input
                    id={`assump-${f.key}`}
                    className={styles.fieldInput}
                    type="number"
                    step={f.step}
                    min={f.min}
                    max={f.max}
                    value={isNaN(assumptions[f.key] as number) ? "" : (assumptions[f.key] as number)}
                    onChange={(e) => handleNumChange(f.key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className={styles.sectionGroup}>
            <h3 className={styles.groupHeading}>Grid Export Policy</h3>
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={assumptions.exportAllowed}
                onChange={(e) => setAssumptions({ ...assumptions, exportAllowed: e.target.checked })}
              />
              <span>Project permits export to utility grid</span>
            </label>
            <div className={styles.fieldsGrid}>
              {EXPORT_FIELDS.map((f) => (
                <div key={f.key} className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor={`assump-${f.key}`}>
                    {f.label}
                  </label>
                  <input
                    id={`assump-${f.key}`}
                    className={styles.fieldInput}
                    type="number"
                    step={f.step}
                    min={f.min}
                    value={isNaN(assumptions[f.key] as number) ? "" : (assumptions[f.key] as number)}
                    onChange={(e) => handleNumChange(f.key, e.target.value)}
                  />
                </div>
              ))}
              <div className={styles.field} style={{ gridColumn: "1 / -1" }}>
                <label className={styles.fieldLabel} htmlFor="assump-exportEvidence">
                  Export permission and tariff evidence
                </label>
                <input
                  id="assump-exportEvidence"
                  className={styles.fieldInput}
                  placeholder="e.g. Utility interconnection agreement reference or PPA gazette notice"
                  value={assumptions.exportEvidence}
                  onChange={(e) => setAssumptions({ ...assumptions, exportEvidence: e.target.value })}
                />
              </div>
            </div>
          </div>

          {warnings.length > 0 ? (
            <div className={styles.warningNotice} role="note">
              <strong>Consistency warnings:</strong>
              <ul style={{ margin: "4px 0 0", paddingLeft: "18px" }}>
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className={styles.successNotice}>
              No arithmetic inconsistencies detected. Equipment compatibility and project evidence still require review.
            </p>
          )}
        </div>
      </details>

      <details className={styles.disclosure}>
        <summary className={styles.disclosureSummary}>
          <span>Annual Reference Comparison</span>
          <small>Cross-check annual dispatch against PVsyst or external CSV schedules</small>
        </summary>
        <div className={styles.disclosureBody}>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--muted, #5c6b64)", lineHeight: 1.5 }}>
            CSV format: <code>month,solarKwh,loadKwh,gridImportKwh,gridExportKwh</code>. Supply all 12 months.
            <code>solarKwh</code> must mean AC inverter output before battery losses; PVsyst EArray and final delivered energy are different boundaries.
          </p>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="comparison-source">
              Source, model version and weather dataset
            </label>
            <input
              id="comparison-source"
              className={styles.fieldInput}
              placeholder="e.g. PVsyst v7.4 with TMY3 Nairobi weather dataset"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setResult(null);
              }}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="comparison-inputs">
              Annual simulation inputs (JSON)
            </label>
            <textarea
              id="comparison-inputs"
              className={styles.textarea}
              rows={5}
              placeholder="Paste JSON simulation input payload..."
              value={inputs}
              onChange={(e) => {
                setInputs(e.target.value);
                setResult(null);
              }}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor="comparison-reference">
              External monthly results (CSV)
            </label>
            <textarea
              id="comparison-reference"
              className={styles.textarea}
              rows={5}
              placeholder="month,solarKwh,loadKwh,gridImportKwh,gridExportKwh&#10;1,14200,12000,1500,3700&#10;..."
              value={reference}
              onChange={(e) => {
                setReference(e.target.value);
                setResult(null);
              }}
            />
          </div>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={matched}
              onChange={(e) => {
                setMatched(e.target.checked);
                setResult(null);
              }}
            />
            <span>I have matched weather, load, modelling year, electrical energy boundaries, battery dispatch and export policy.</span>
          </label>

          <div className={styles.buttonRow}>
            <button
              type="button"
              className="primary-button"
              disabled={!matched || !source.trim()}
              onClick={handleRunComparison}
            >
              Run reference comparison
            </button>
          </div>

          {error && <p className={styles.warningNotice} role="alert">{error}</p>}

          {result && (
            <div>
              <p style={{ margin: "14px 0 6px", fontSize: "13px", fontWeight: 600 }}>
                Source: {source}. Differences are diagnostic, not a validation certificate. A zero reference has no percentage difference.
              </p>
              <div className={styles.tableWrap}>
                <table className={styles.compareTable}>
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Metric</th>
                      <th>Reference kWh</th>
                      <th>App kWh</th>
                      <th>Difference kWh</th>
                      <th>Difference %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.map((r) => {
                      const isNegative = r.deltaKwh < 0;
                      return (
                        <tr key={`${r.month}-${r.metric}`}>
                          <td>Month {r.month}</td>
                          <td>{r.metric}</td>
                          <td>{r.reference.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td>{r.actual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className={isNegative ? styles.diffNegative : styles.diffPositive}>
                            {r.deltaKwh > 0 ? `+${r.deltaKwh.toFixed(2)}` : r.deltaKwh.toFixed(2)}
                          </td>
                          <td>{r.deltaPercent !== null && r.deltaPercent !== undefined ? `${r.deltaPercent.toFixed(2)}%` : "N/A"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className={styles.buttonRow} style={{ marginTop: "14px" }}>
                <button type="button" className="secondary-button" onClick={() => window.print()}>
                  Print review / Save PDF
                </button>
              </div>
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
