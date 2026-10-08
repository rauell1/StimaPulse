"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function SolarMonitoringUpload({ runId }: { runId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return <details className="simple-disclosure no-print"><summary>Check actual solar readings (optional)</summary>
    <p className="field-hint">Upload your meter or inverter export. CSV columns: timestamp, solar_kw. Timestamps need a time zone, for example 2026-10-08T10:00:00+03:00. Use readings every 15, 30 or 60 minutes.</p>
    <p className="field-hint">For a weather-adjusted comparison, also include poa_wm2, ambient_temp_c and wind_mps. Otherwise, we compare with the saved typical weather and label it clearly.</p>
    <a href="/templates/solar-readings.csv" download className="text-link">Download an example CSV</a>
    <form onSubmit={async event => {
      event.preventDefault(); const data = new FormData(event.currentTarget); const file = data.get("file");
      if (!(file instanceof File) || file.size > 2_000_000 || file.size === 0) { setMessage("Choose a CSV file smaller than 2 MB."); return; }
      setPending(true); setMessage("");
      try {
        const response = await fetch(`/api/runs/${runId}/monitoring`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv: await file.text(), advanced: data.get("advanced") === "on" }) });
        const result = await response.json();
        setMessage(response.ok ? "Performance check saved. It is also included in your proposal downloads." : result.error ?? "The check could not be completed.");
        if (response.ok) router.refresh();
      } catch { setMessage("The check could not be completed. Keep your CSV and try again."); }
      finally { setPending(false); }
    }}>
      <label>Solar readings CSV<input name="file" type="file" accept=".csv,text/csv" required disabled={pending} /></label>
      <label className="toggle-field"><input type="checkbox" name="advanced" disabled={pending} />Also check long-term losses (more than one year of readings)</label>
      <button className="oauth-button" disabled={pending} aria-busy={pending}>{pending ? "Checking readings…" : "Check performance"}</button>
    </form>
    {message && <p role="status">{message}</p>}
  </details>;
}
