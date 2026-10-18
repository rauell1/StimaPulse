"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { LegalOperator } from "./operator";
import { LEGAL_DOCUMENTS } from "./documents";
type State = { manifest?: { hash: string; operator: LegalOperator; documents: typeof LEGAL_DOCUMENTS }; receiptExists?: boolean; accepted?: boolean; acceptedAt?: string | null; error?: string };
/** With `onlyWhenNeeded`, the card stays hidden unless the current terms still need accepting. */
export function LegalAcceptanceCard({ onlyWhenNeeded = false }: { onlyWhenNeeded?: boolean } = {}) {
  const [state, setState] = useState<State | null>(null);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/legal/acceptance", { cache: "no-store" }).then(r => r.json()).then(data => { if (active) setState(data); }).catch(() => { if (active) setState({ error: "Legal document history is unavailable. Try again later." }); });
    return () => { active = false; };
  }, []);
  async function accept() {
    if (!state?.manifest || !terms || !privacy) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/legal/acceptance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ manifestHash: state.manifest.hash, termsAccepted: terms, privacyAcknowledged: privacy }) });
      const result = await response.json();
      if (response.status === 409) {
        setTerms(false); setPrivacy(false); setState(null);
        const updated = await fetch("/api/legal/acceptance", { cache: "no-store" });
        setState(await updated.json()); setMessage("The documents changed. Review the refreshed versions and confirm your choices again."); return;
      }
      if (!response.ok || !result.accepted) { setMessage(result.error ?? "Acceptance was not recorded."); return; }
      setState({ ...state, receiptExists: true, accepted: true, acceptedAt: result.acceptedAt });
    } catch { setMessage("Acceptance was not recorded. Check your connection and try again."); }
    finally { setBusy(false); }
  }
  if (onlyWhenNeeded && (!state || state.accepted)) return null;
  return <section className="ws-card legal-acceptance" aria-label="Legal documents and acceptance">
    <h2>Legal documents</h2><p className="ws-muted">Terms acceptance is separate from optional analytics and marketing choices.</p>
    <ul className="legal-acceptance-docs">{Object.values(state?.manifest?.documents ?? LEGAL_DOCUMENTS).map(doc => <li key={doc.version}><Link href={doc.path} target="_blank" rel="noopener noreferrer">{doc.title}</Link> <small>{doc.version}</small></li>)}</ul>
    {!state && <p role="status">Loading acceptance history...</p>}
    {state?.error && <p role="status">{state.error}</p>}
    {state?.manifest && <p className="ws-muted">Service operator: {state.manifest.operator.name}.</p>}
    {state?.accepted ? <p role="status" className="legal-acceptance-done">Current terms accepted{state.acceptedAt ? ` on ${new Date(state.acceptedAt).toLocaleString()}` : ""}. Your server receipt records the operator and document versions.</p> : state?.manifest ? <div className="legal-acceptance-form">
      <label><input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} /><span>I agree to the current Terms of service.</span></label>
      <label><input type="checkbox" checked={privacy} onChange={e => setPrivacy(e.target.checked)} /><span>I have read the Privacy notice. This does not opt me into marketing or analytics.</span></label>
      <button type="button" className="primary-button" disabled={!terms || !privacy || busy} onClick={accept}>{busy ? "Recording..." : "Record terms acceptance"}</button>
    </div> : null}
    {state?.receiptExists && <p><a href="/api/legal/acceptance/export">Download your latest acceptance record (JSON)</a></p>}
    {message && <p role="alert">{message}</p>}
  </section>;
}
