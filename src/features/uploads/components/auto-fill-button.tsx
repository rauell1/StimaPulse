"use client";

import { useState } from "react";
import { toast } from "sonner"; // Assuming sonner is used, or replace with console.log

export function AutoFillButton({ assetId, onExtracted }: { assetId: string, onExtracted: (data: any) => void }) {
  const [loading, setLoading] = useState(false);

  const handleExtract = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/uploads/${assetId}/extract`, { method: "POST" });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = await res.json();
      console.log("Extracted data:", data);
      onExtracted(data);
    } catch (err) {
      console.error(err);
      alert("Extraction failed: " + String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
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
  );
}
