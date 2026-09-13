"use client";
import { useRef, useState } from "react";
import { parseMeasuredLoadCsv, type MeasuredLoadProfile } from "@/domain/measured-load";
export function MeasuredLoadImport({ onImport }: { onImport: (profile: { hourlyKw: number[]; dailyKwh: number; peakKw: number; source: string }) => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const [offset, setOffset] = useState("");
  const [gaps, setGaps] = useState(false);
  const [preview, setPreview] = useState<(MeasuredLoadProfile & { source: string }) | null>(null);
  const request = useRef(0);
  return <section className="measured-load-import">
    <h3>Measured demand review</h3>
    <label>UTC offset for Unix timestamps (hours)<input type="number" min="-12" max="14" step="0.25" value={offset} placeholder="For example, 3 for Kenya" onChange={e => { request.current++; setOffset(e.target.value); setPreview(null); }} /></label>
    <label><input type="checkbox" checked={gaps} onChange={e => { request.current++; setGaps(e.target.checked); setPreview(null); }} />Exclude missing intervals and review incomplete data</label>
    <label>Measured demand CSV<input type="file" accept=".csv,text/csv" onChange={async e => {
      const file = e.target.files?.[0]; const id = ++request.current; setPreview(null); setMessage(null); if (!file) return;
      try {
        if (file.size > 10_000_000) throw new Error("CSV exceeds 10 MB.");
        const profile = parseMeasuredLoadCsv(await file.text(), { utcOffsetHours: offset === "" ? undefined : Number(offset), allowGaps: gaps });
        if (request.current === id) setPreview({ ...profile, source: file.name });
      } catch (error) { if (request.current === id) setMessage(error instanceof Error ? error.message : "Could not read CSV."); }
      e.target.value = "";
    }} /></label>
    <p className="field-hint">Comma or semicolon CSV: timestamp plus power_kw, watt, energy_kwh (interval), or kwh (cumulative). ISO timestamps need a timezone; Unix seconds need the offset above. Optional pf, vrms, irms and freq columns support _a, _b and _c phase suffixes.</p>
    {preview ? <div>
      <p>{preview.totalKwh.toFixed(2)} kWh observed over {preview.observedHours.toFixed(2)} hours; {(preview.completenessFrac * 100).toFixed(1)}% coverage. Peak {preview.peakKw.toFixed(2)} kW.</p>
      <p>Representative daily profile: {preview.dailyKwh.toFixed(2)} kWh. This averages each clock hour; it is not an annual measurement.</p>
      {preview.warnings.map(w => <p key={w} role="note">{w}</p>)}
      <details><summary>Daily energy and electrical measurements</summary><div style={{ overflowX: "auto" }}><table><caption>Observed daily energy; partial days are not extrapolated</caption><thead><tr><th>Date</th><th>kWh</th><th>Hours covered</th></tr></thead><tbody>{preview.daily.map(d => <tr key={d.date}><td>{d.date}</td><td>{d.kwh.toFixed(2)}</td><td>{d.observedHours.toFixed(2)}</td></tr>)}</tbody></table>
      <table><caption>Electrical readings (source units); averages are sample averages</caption><thead><tr><th>Metric</th><th>Minimum</th><th>Average</th><th>Maximum</th></tr></thead><tbody>{preview.electrical.map(d => <tr key={d.metric}><th>{d.metric}</th><td>{d.min.toFixed(2)}</td><td>{d.average.toFixed(2)}</td><td>{d.max.toFixed(2)}</td></tr>)}</tbody></table></div></details>
      <button type="button" className="btn-primary" onClick={() => { onImport(preview); setMessage(`Applied reviewed profile from ${preview.source}.`); }}>Apply reviewed demand profile</button>
    </div> : null}
    {message ? <p role="status">{message}</p> : null}
  </section>;
}
