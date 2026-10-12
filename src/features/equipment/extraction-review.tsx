"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import type { EquipmentKind } from "./profiles";
import type { EquipmentExtraction } from "./extraction";
import { extractEquipmentAction } from "./extraction-actions";
import styles from "./equipment.module.css";

export function ExtractionReview({ assetId, kind, brand, model, onApply }: { assetId: string; kind: EquipmentKind; brand: string; model: string; onApply: (values: Record<string, string>) => void }) {
  const [attested, setAttested] = useState(false);
  const [result, setResult] = useState<EquipmentExtraction>();
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  function extract() {
    setError(""); setResult(undefined); setSelected([]);
    startTransition(async () => {
      try {
        const response = await extractEquipmentAction({ assetId, kind, brand, model, nonConfidential: attested });
        if (!active.current) return;
        setError(response.error ?? ""); setResult(response.result);
      } catch { if (active.current) setError("Analysis was interrupted. Try again or enter specifications manually."); }
    });
  }
  return <section className={styles.review} aria-label="AI datasheet extraction">
    <h3>Extract specifications with AI</h3>
    <p>Enter the manufacturer and exact model above, then select a scanned PDF. Review its model column before applying suggestions. Existing values are replaced only for fields you select.</p>
    <label className={styles.confirm}><input type="checkbox" checked={attested} disabled={pending} onChange={event => setAttested(event.target.checked)} />I confirm this is a public, non-confidential manufacturer datasheet suitable for NVIDIA&apos;s hosted evaluation service.</label>
    <p>PDF text will be sent to NVIDIA for this analysis. Confidential or customer documents must be entered manually. <a className="text-link" href="/privacy">Data handling details</a></p>
    <button type="button" className="secondary-button" disabled={pending || !attested || !assetId || !brand.trim() || !model.trim()} onClick={extract}>{pending ? "Extracting specifications..." : "Extract specifications with AI"}</button>
    <p role="status">{pending ? "Reading the datasheet. This may take up to two minutes." : error}</p>
    {result && <>
      <p>Suggestions for <strong>{brand} {model}</strong>. Confirm each quotation refers to this exact model.</p>
      <ul className={styles.warnings}>{result.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>
      {!result.suggestions.length && <p>No supported specifications could be confirmed. Enter values manually or upload a clearer datasheet.</p>}
      <ul className={styles.suggestions}>{result.suggestions.map(suggestion => <li key={suggestion.key}>
        <label className={styles.confirm}><input type="checkbox" checked={selected.includes(suggestion.key)} onChange={event => setSelected(keys => event.target.checked ? [...keys, suggestion.key] : keys.filter(key => key !== suggestion.key))} /><span>{suggestion.label}: <strong>{suggestion.value}</strong></span></label>
        <blockquote>Page {suggestion.page}: {suggestion.quote}</blockquote>
      </li>)}</ul>
      <button type="button" className="secondary-button" disabled={!selected.length} onClick={() => { onApply(Object.fromEntries(result.suggestions.filter(s => selected.includes(s.key)).map(s => [s.key, s.value]))); setResult(undefined); setSelected([]); }}>Apply reviewed suggestions</button>
      <p>Applying suggestions does not save or verify equipment. Check all fields against the datasheet before saving.</p>
    </>}
  </section>;
}
