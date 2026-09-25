"use client";

import { useState } from "react";

export function AutoFillButton({ assetId, onExtracted }: { assetId: string, onExtracted: (data: any) => void }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleExtract = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch(`/api/uploads/${assetId}/extract`, { method: "POST" });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = await res.json();
      console.log("Extracted data:", data);
      setResult(data);
      onExtracted(data);
    } catch (err) {
      console.error(err);
      alert("Extraction failed: " + String(err));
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
          <ul style={{ margin: 0, paddingLeft: "16px" }}>
            {Object.entries(result).map(([key, value]) => {
              if (value === undefined || value === null) return null;
              return <li key={key}><strong>{key}:</strong> {String(value)}</li>;
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
