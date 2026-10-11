"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function JobRetry({ id }: { id: string }) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function retry() {
    if (!confirmed || pending) return;
    setPending(true); setMessage("");
    try {
      const response = await fetch("/api/operations/jobs/retry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const body = await response.json();
      if (!response.ok) { setMessage(response.status === 403 ? (body.error || "Sign in again before retrying.") : response.status === 409 ? "This job is no longer eligible. Refresh the page." : "Retry failed. Try again later."); return; }
      setMessage("Retry queued. The one-minute reconciliation schedule will deliver it.");
      router.refresh();
    } catch { setMessage("Could not confirm the retry. Refresh the page before trying again."); }
    finally { setPending(false); }
  }
  return <div style={{ display: "grid", gap: "0.5rem" }}>
    <label style={{ display: "flex", alignItems: "start", gap: "0.5rem" }}><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I reviewed the failure and corrected its cause.</label>
    <button type="button" disabled={!confirmed || pending} onClick={retry} className="btn btn-primary">{pending ? "Queuing…" : "Retry job"}</button>
    {message && <p role="status">{message}</p>}
  </div>;
}
