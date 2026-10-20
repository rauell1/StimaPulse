"use client";
import { useRef, useState } from "react";
import { parseMeasuredLoadCsv, type MeasuredLoadProfile } from "@/domain/measured-load";

export function MeasuredLoadImport({ onImport }: { onImport: (profile: { hourlyKw: number[]; dailyKwh: number; peakKw: number; source: string }) => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const [offset, setOffset] = useState("");
  const [gaps, setGaps] = useState(false);
  const [preview, setPreview] = useState<(MeasuredLoadProfile & { source: string }) | null>(null);
  const request = useRef(0);

  return (
    <details className="measured-load-import-card">
      <summary className="measured-load-summary">
        <span>Upload meter readings (optional)</span>
        <small>Hourly readings from a meter or data logger, as a CSV file</small>
      </summary>
      <div className="measured-load-body">
        <div className="form-field-group">
          <label htmlFor="utc-offset-input" className="form-label">
            UTC offset for Unix timestamps (hours)
          </label>
          <div className="measured-offset-row">
            <input
              id="utc-offset-input"
              type="number"
              min="-12"
              max="14"
              step="0.25"
              value={offset}
              placeholder="0"
              className="measured-offset-input"
              onChange={(e) => {
                request.current++;
                setOffset(e.target.value);
                setPreview(null);
              }}
            />
            <button
              type="button"
              className={`secondary-button measured-example-btn${offset === "3" ? " is-active" : ""}`}
              aria-pressed={offset === "3"}
              onClick={() => {
                request.current++;
                setOffset("3");
                setPreview(null);
              }}
              title="Set UTC offset to 3 for Kenya (EAT)"
            >
              For example: 3 for Kenya
            </button>
          </div>
          <small className="field-hint">
            Use 3 for East Africa Time (EAT), 0 for UTC, or enter your local offset.
          </small>
        </div>

        <label className="toggle-field measured-checkbox-label">
          <input
            type="checkbox"
            checked={gaps}
            onChange={(e) => {
              request.current++;
              setGaps(e.target.checked);
              setPreview(null);
            }}
          />
          <span>Exclude missing intervals and review incomplete data</span>
        </label>

        <div className="form-field-group">
          <label className="form-label">
            Measured demand CSV
          </label>
          <div className="measured-file-row">
            <label htmlFor="csv-file-input" className="secondary-button">
              Choose File
            </label>
            <span className="measured-file-name">
              {preview?.source || "No file chosen"}
            </span>
          </div>
          <input
            id="csv-file-input"
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              const id = ++request.current;
              setPreview(null);
              setMessage(null);
              if (!file) return;
              try {
                if (file.size > 10_000_000) throw new Error("CSV exceeds 10 MB.");
                const profile = parseMeasuredLoadCsv(await file.text(), {
                  utcOffsetHours: offset === "" ? undefined : Number(offset),
                  allowGaps: gaps,
                });
                if (request.current === id) setPreview({ ...profile, source: file.name });
              } catch (error) {
                if (request.current === id)
                  setMessage(error instanceof Error ? error.message : "Could not read CSV.");
              }
              e.target.value = "";
            }}
          />
        </div>

        <p className="field-hint">
          Comma or semicolon CSV: timestamp plus power_kw, watt, energy_kwh (interval), or kwh (cumulative). ISO timestamps need a timezone; Unix seconds need the offset above. Optional pf, vrms, irms and freq columns support _a, _b and _c phase suffixes.
        </p>

        {preview ? (
          <div className="measured-preview-box">
            <p>
              <strong>{preview.totalKwh.toFixed(2)} kWh</strong> observed over {preview.observedHours.toFixed(2)} hours ({(preview.completenessFrac * 100).toFixed(1)}% coverage). Peak <strong>{preview.peakKw.toFixed(2)} kW</strong>.
            </p>
            <p className="field-hint">
              Representative daily profile: {preview.dailyKwh.toFixed(2)} kWh. This averages each clock hour; it is not an annual measurement.
            </p>
            {preview.warnings.map((w) => (
              <p key={w} role="note" className="warning-note">{w}</p>
            ))}
            <details className="measured-details">
              <summary>
                Daily energy and electrical measurements
              </summary>
              <div className="measured-details-tables">
                <table className="report-table">
                  <caption>Observed daily energy; partial days are not extrapolated</caption>
                  <thead>
                    <tr><th>Date</th><th>kWh</th><th>Hours covered</th></tr>
                  </thead>
                  <tbody>
                    {preview.daily.map((d) => (
                      <tr key={d.date}>
                        <td>{d.date}</td>
                        <td>{d.kwh.toFixed(2)}</td>
                        <td>{d.observedHours.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="report-table">
                  <caption>Electrical readings (source units); averages are sample averages</caption>
                  <thead>
                    <tr><th>Metric</th><th>Minimum</th><th>Average</th><th>Maximum</th></tr>
                  </thead>
                  <tbody>
                    {preview.electrical.map((d) => (
                      <tr key={d.metric}>
                        <th>{d.metric}</th>
                        <td>{d.min.toFixed(2)}</td>
                        <td>{d.average.toFixed(2)}</td>
                        <td>{d.max.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <button
              type="button"
              className="primary-button measured-apply"
              onClick={() => {
                onImport(preview);
                setMessage(`Applied reviewed profile from ${preview.source}.`);
              }}
            >
              Apply reviewed demand profile
            </button>
          </div>
        ) : null}
        {message ? <p role="status" className="status-message">{message}</p> : null}
      </div>
    </details>
  );
}
