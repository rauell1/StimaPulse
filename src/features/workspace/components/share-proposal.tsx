"use client";

import { useState } from "react";

/**
 * Free plan's main action on the proposal: share the web page. Uses the
 * device share sheet where there is one, otherwise copies the link.
 */
export function ShareProposalButton({ title }: { title: string }) {
  const [status, setStatus] = useState("");
  async function share() {
    const url = window.location.href.split("?")[0].split("#")[0];
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        setStatus("Shared. People in your organization can open it after signing in.");
        return;
      }
      await navigator.clipboard.writeText(url);
      setStatus("Link copied. People in your organization can open it after signing in. For a client, choose More, Print page, then Save as PDF.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setStatus(`Copy this link: ${url}`);
    }
  }
  return (
    <>
      <button type="button" className="primary-button" onClick={share}>Share the web proposal</button>
      <p className="doc-toolbar-status" role="status" aria-live="polite">{status}</p>
    </>
  );
}
