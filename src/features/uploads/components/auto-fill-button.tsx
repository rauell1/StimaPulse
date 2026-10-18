"use client";

import { useEffect, useState } from "react";
import styles from "./auto-fill-button.module.css";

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

const documentLabels: Record<string, string> = {
  energyDemandKwhPerDay: "Daily electricity use (kWh)", peakLoadKw: "Highest power needed (kW)",
  essentialLoadKw: "Power needed during an outage (kW)", backupHours: "Backup time (hours)",
  solarTargetCapacityKw: "Proposed solar capacity (kW)", batteryTargetCapacityKwh: "Proposed battery storage (kWh)",
  utilityTariffRate: "Electricity price per kWh", inverterCapacityKw: "Inverter capacity (kW)",
  countryCode: "Country", projectSummary: "Project summary", openQuestions: "Please check these details",
  evChargerCount: "EV chargers", evChargerPowerKw: "EV charger power (kW)", batteryPowerKw: "Battery power (kW)",
  siteName: "Site name", budget: "Budget",
};
const unitWords: Record<string, string> = { Ev: "EV", Kw: "(kW)", Kwh: "(kWh)", Pv: "PV" };
function documentFieldLabel(key: string) {
  if (documentLabels[key]) return documentLabels[key];
  const words = key.replace(/([a-z])([A-Z])/g, "$1 $2").split(" ").map(word => unitWords[word.charAt(0).toUpperCase() + word.slice(1)] ?? word.toLowerCase());
  const label = words.join(" ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}
function isEmptyValue(value: unknown) {
  return value === undefined || value === null || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0);
}

export function AutoFillButton({ assetId, onExtracted }: { assetId: string, onExtracted: (data: ProjectDocumentExtraction) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("loading");
  const [result, setResult] = useState<ProjectDocumentExtraction | null>(null);
  const [retryable, setRetryable] = useState(true);
  const [applied, setApplied] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  useEffect(() => {
    if (loading) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const res = await fetch(`/api/uploads/${assetId}/extract`, { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw new Error("Could not check document analysis. Please retry.");
        const data = await res.json();
        if (controller.signal.aborted) return;
        setStatus(data.status);
        setRetryable(data.retryable !== false);
        setResult(data.result);
        setReviewed(false);
        setError(data.error);
        if (["processing", "scanning"].includes(data.status)) timer = setTimeout(poll, 3000);
      } catch (err) {
        if (!controller.signal.aborted) {
          setStatus("failed");
          setError(err instanceof Error ? err.message : "Could not check analysis.");
        }
      }
    }
    void poll();
    return () => { controller.abort(); if (timer) clearTimeout(timer); };
  }, [assetId, loading]);

  const handleExtract = async () => {
    if (status === "completed" && result) {
      if (!reviewed) return;
      onExtracted(result);
      setApplied(true);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/uploads/${assetId}/extract`, { method: "POST" });
      const data = await res.json().catch(() => null) as { status?: string; retryable?: boolean; result?: ProjectDocumentExtraction | null; error?: string } | null;
      // Surface the server's specific reason (limit reached, not permitted, busy) instead of a generic failure.
      if (!res.ok && !data?.status) throw new Error(data?.error ?? "Could not start analysis. Please retry.");
      if (!data) throw new Error("Could not start analysis. Please retry.");
      setStatus(data.status ?? "failed");
      setRetryable(data.retryable !== false);
      setResult(data.result ?? null);
      setError(data.error ?? null);
    } catch (err) {
      setStatus("failed");
      setError(err instanceof Error ? err.message : "Document analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.wrapper}>
      <button
        className={styles.action}
        type="button"
        onClick={handleExtract}
        disabled={!retryable || loading || (status === "completed" && !reviewed) || ["loading", "processing", "scanning", "blocked"].includes(status)}
      >
        {loading || status === "loading" ? "Checking your document..." : status === "scanning" ? "Checking file safety..." : status === "blocked" ? "File unavailable for safety" : status === "processing" ? "Reading your document..." : status === "not_permitted" ? "AI analysis not permitted" : status === "failed" ? (retryable ? "Retry analysis" : "Analysis limit reached") : status === "idle" ? "Analyze document" : "Use these details"}
      </button>

      {error && <p role="alert" className={styles.error}>{error}</p>}

      {result && (
        <div className={styles.review}>
          <p className={styles.reviewTitle}>{applied ? "Applied to assessment" : "Ready to review"}</p>
          <p className={styles.reviewNote}>Check these values against the original document before calculation. Missing values are not confirmed facts.</p>
          <p className={styles.reviewNote}>Existing equipment and proposed additions are different inputs. A proposal deadline is not a completion date.</p>
          <ul className={styles.details}>
            {Object.entries(result).map(([key, value]) => {
              if (isEmptyValue(value) || key === "sourceEvidence") return null;
              const display = Array.isArray(value) ? value.join("; ") : String(value);
              return <li key={key}><strong>{documentFieldLabel(key)}:</strong> {display}</li>;
            })}
          </ul>
          {Array.isArray(result.sourceEvidence) && result.sourceEvidence.length > 0 && (
            <>
              <p className={styles.evidenceTitle}>Where these details came from</p>
              <ul className={styles.evidence}>
                {(result.sourceEvidence as { field: string; quote: string; page: number | null }[]).map(item => (
                  <li key={item.field}><strong>{documentFieldLabel(item.field)}</strong>{item.page ? ` (page ${item.page})` : ""}: &ldquo;{item.quote}&rdquo;</li>
                ))}
              </ul>
            </>
          )}
          {!Array.isArray(result.sourceEvidence) && <p>This saved analysis predates source-evidence checks. Verify every value against the document.</p>}
          <label className={styles.confirmation}>
            <input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
            I checked the values and units against the source. I will correct any differences in the assessment before calculating.
          </label>
        </div>
      )}
    </div>
  );
}
