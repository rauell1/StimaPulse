"use client";

import { useState } from "react";

export interface ProjectDocumentExtraction extends Record<string, unknown> {
  projectSummary?: string;
  siteName?: string;
  countryCode?: string;
  energyDemandKwhPerDay?: number;
  peakLoadKw?: number;
  essentialLoadKw?: number;
  backupHours?: number;
  utilityTariffRate?: number;
  solarTargetCapacityKw?: number;
  batteryTargetCapacityKwh?: number;
  batteryPowerKw?: number;
  inverterCapacityKw?: number;
  budget?: number;
  evChargerCount?: number;
  evChargerPowerKw?: number;
}

export function AutoFillButton({ assetId, onExtracted }: { assetId: string, onExtracted: (data: ProjectDocumentExtraction) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ProjectDocumentExtraction | null>(null);

  const handleExtract = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`/api/uploads/${assetId}/extract`, { method: "POST" });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = await res.json() as ProjectDocumentExtraction;
      setResult(data);
      onExtracted(data);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Document analysis failed. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-end" }}>
      <button
        onClick={handleExtract}
        disabled={loading}
        style={{
          padding: "4px 12px",
          fontSize: "12px",
          borderRadius: "4px",
          border: "1px solid var(--line)",
          background: "#fff",
          cursor: loading ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          gap: "6px",
        }}
      >
        {loading ? "Extracting..." : "✨ Auto-fill from Document"}
      </button>

      {error && <p role="alert" style={{ margin: 0, maxWidth: "320px", color: "#b91c1c", fontSize: "12px" }}>{error}</p>}

      {result && (
        <div style={{ 
          background: "var(--moss, #ecfdf5)", 
          border: "1px solid #a7f3d0", 
          borderRadius: "6px", 
          padding: "12px", 
          fontSize: "12px",
          color: "#065f46",
          textAlign: "left",
          width: "250px"
        }}>
          <p style={{ margin: "0 0 8px 0", fontWeight: 600 }}>✅ Extracted Successfully!</p>
          <ul style={{ margin: 0, paddingLeft: "16px", maxHeight: "280px", overflowY: "auto" }}>
            {Object.entries(result).map(([key, value]) => {
              if (value === undefined || value === null) return null;
              const display = Array.isArray(value) ? value.join("; ") : String(value);
              return <li key={key}><strong>{key}:</strong> {display}</li>;
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
