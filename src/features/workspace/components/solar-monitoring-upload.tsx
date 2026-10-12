"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { parseMeasuredReadings, summarizeMeasuredReadings, type MeasuredReadingsSummary as Summary } from "@/domain/measured-readings";
import { MeasuredReadingsSummary } from "./measured-readings-summary";

export function SolarMonitoringUpload({ runId, savedSummary }: { runId: string; savedSummary?: Summary }) {
  const router = useRouter();
  const [advanced, setAdvanced] = useState(false);
  const [pending, setPending] = useState(false), [message, setMessage] = useState("");
  const [csv, setCsv] = useState(""), [preview, setPreview] = useState<Summary>(), [confirmed, setConfirmed] = useState(false);
  async function save(mode: "summary" | "weather") {
    if (!csv || !confirmed) return;
    setPending(true); setMessage("");
    try {
      const response = await fetch(`/api/runs/${runId}/monitoring`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv, mode, advanced }) });
      const result = await response.json();
      setMessage(response.ok ? mode === "summary" ? "Measured readings saved and included in proposal downloads. Calculation assumptions are unchanged." : "Weather performance check saved and included in proposal downloads." : result.error ?? "The check could not be completed.");
      if (response.ok) { if (result.summary) setPreview(result.summary); router.refresh(); }
    } catch { setMessage("The check could not be completed. Keep your CSV and try again."); }
    finally { setPending(false); }
  }
  return <details className="simple-disclosure no-print"><summary>Compare measured generation and consumption</summary>
    <p className="field-hint">CSV needs timestamp and at least one of solar_kw, load_kw or grid_import_kw. Power must be in kW. Timestamps need a time zone, for example 2026-10-08T10:00:00+03:00. Use 15, 30 or 60-minute readings and leave missing values blank. Supported exporter headings also include Time, PV power (kW), Load power (kW) and Grid import (kW).</p>
    <a href="/templates/measured-readings.csv" download className="text-link">Download a generation and consumption example</a>
    <form className="ws-form" onSubmit={async event => {
      event.preventDefault(); setCsv(""); setPreview(undefined); setConfirmed(false); setMessage("");
      const file = new FormData(event.currentTarget).get("file");
      if (!(file instanceof File) || file.size > 2_000_000 || file.size === 0) { setMessage("Choose a CSV file smaller than 2 MB."); return; }
      setPending(true);
      try { const text = await file.text(); const summary = summarizeMeasuredReadings(parseMeasuredReadings(text)); setCsv(text); setPreview(summary); }
      catch (error) { setMessage(error instanceof Error ? error.message : "Check the CSV readings."); }
      finally { setPending(false); }
    }}>
      <label>Measured readings CSV<input name="file" type="file" accept=".csv,text/csv" required disabled={pending} onChange={() => { setCsv(""); setPreview(undefined); setConfirmed(false); setMessage(""); }} /></label>
      <button className="secondary-button" disabled={pending}>{pending ? "Working..." : "Review CSV before saving"}</button>
    </form>
    {preview && <><MeasuredReadingsSummary summary={preview} /><label className="toggle-field"><input type="checkbox" checked={confirmed} disabled={pending} onChange={event => setConfirmed(event.target.checked)} />I checked the units, timestamps and meter boundaries for this installation.</label><button type="button" className="secondary-button" disabled={pending || !confirmed} onClick={() => save("summary")}>Save measured readings summary</button>
      <details className="engineering-details"><summary>Optional weather analysis</summary><p>For a solar performance check, use canonical timestamp and solar_kw headings; optionally include poa_wm2, ambient_temp_c and wind_mps. The weather service must be configured. Without measured weather, its comparison uses a typical year. Saving the readings summary above works independently.</p><label className="toggle-field"><input type="checkbox" checked={advanced} disabled={pending} onChange={event => setAdvanced(event.target.checked)} />Also check long-term losses (more than one year of readings)</label><button type="button" className="secondary-button" disabled={pending || !confirmed} onClick={() => save("weather")}>Check solar performance with weather service</button></details></>}
    {savedSummary && !preview && <MeasuredReadingsSummary summary={savedSummary} />}
    {message && <p role="status">{message}</p>}
  </details>;
}
