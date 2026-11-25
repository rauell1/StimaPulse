"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { LEGAL_DOCUMENTS } from "./documents";
export type SignupAcceptance = { manifestHash: string; termsAccepted: boolean; privacyAcknowledged: boolean };
export function SignupTerms({ onChange }: { onChange: (value: SignupAcceptance | null) => void }) {
  const [manifest, setManifest] = useState<{ hash: string; operator: { name: string }; documents: typeof LEGAL_DOCUMENTS } | null>(null);
  const [error, setError] = useState("");
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/legal/documents", { cache: "no-store" }).then(async r => { const body = await r.json(); if (!active) return; if (!r.ok || !body.manifest) setError(body.error ?? "Legal documents are unavailable."); else setManifest(body.manifest); }).catch(() => { if (active) setError("Legal documents are unavailable. Try again later."); });
    return () => { active = false; };
  }, []);
  useEffect(() => { onChange(manifest ? { manifestHash: manifest.hash, termsAccepted: terms, privacyAcknowledged: privacy } : null); }, [manifest, terms, privacy, onChange]);
  return <fieldset className="signup-terms"><legend>Before you create an account</legend>
    {error && <p role="alert">{error}</p>}
    {!manifest && !error && <p role="status">Loading current documents...</p>}
    {manifest && <><p className="signup-terms-operator">Service operator: StimaPulse.</p>
      <label><input type="checkbox" required checked={terms} onChange={e => setTerms(e.target.checked)} /><span>I agree to the <Link href={manifest.documents.terms.path} target="_blank" rel="noopener noreferrer">Terms of service</Link> ({manifest.documents.terms.version}).</span></label>
      <label><input type="checkbox" required checked={privacy} onChange={e => setPrivacy(e.target.checked)} /><span>I have read the <Link href={manifest.documents.privacy.path} target="_blank" rel="noopener noreferrer">Privacy notice</Link> ({manifest.documents.privacy.version}).</span></label>
      <p className="signup-terms-note">These are required for your account. They do not opt you into analytics or marketing.</p>
    </>}
  </fieldset>;
}
