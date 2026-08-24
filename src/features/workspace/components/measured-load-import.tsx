"use client";

import { useState } from "react";
import { parseMeasuredLoadCsv } from "@/domain/measured-load";

export function MeasuredLoadImport({ onImport }: { onImport: (profile: { hourlyKw: number[]; dailyKwh: number; peakKw: number; source: string }) => void }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="measured-load-import" style={{ border: "2px dashed var(--line)", padding: "16px", borderRadius: "8px", background: "#fdfdfd", marginTop: "12px", marginBottom: "12px" }}>
      <label style={{ display: "block", fontWeight: 600 }}>
        Measured demand CSV
        <input
          type="file"
          accept=".csv,text/csv"
          style={{ display: "block", marginTop: "12px", width: "100%", cursor: "pointer" }}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              const profile = parseMeasuredLoadCsv(await file.text());
              onImport({ ...profile, source: file.name });
              setMessage(`Imported ${profile.sampleDays} day(s) at ${profile.intervalMinutes}-minute resolution.${profile.warnings.length ? ` ${profile.warnings.join(" ")}` : ""}`);
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "The demand file could not be read.");
            }
          }}
        />
      </label>
      <small className="field-hint">CSV columns: timestamp plus power_kw or energy_kwh. Timestamps must include a timezone.</small>
      {message ? <p className="report-note" role="status">{message}</p> : null}
    </div>
  );
}
