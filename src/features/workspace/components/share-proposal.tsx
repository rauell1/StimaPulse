"use client";

import { useState } from "react";

export interface WhatsAppProposalData {
  title: string;
  figures?: { label: string; value: string }[];
  chips?: string[];
  url?: string;
  customText?: string;
}

/** Formats a clean WhatsApp message with proposal key metrics. */
export function formatWhatsAppMessage({
  title,
  figures,
  chips,
  url,
  customText,
}: WhatsAppProposalData): string {
  if (customText) {
    return url ? `${customText}\n\n${url}` : customText;
  }
  const lines: string[] = [`*Solar Proposal: ${title}*`];
  if (figures && figures.length > 0) {
    lines.push("");
    figures.forEach((f) => {
      lines.push(`• ${f.label}: ${f.value}`);
    });
  }
  if (chips && chips.length > 0) {
    lines.push(`• System: ${chips.join(" | ")}`);
  }
  if (url) {
    lines.push("");
    lines.push("View the proposal:");
    lines.push(url);
  }
  return lines.join("\n");
}

/**
 * One-click share to WhatsApp. Opens WhatsApp with a pre-filled summary
 * of the solar proposal (capex, first-year savings, payback, and web link).
 */
export function ShareToWhatsAppButton({
  title,
  figures,
  chips,
  customText,
  label = "Share on WhatsApp",
  variant = "button",
  className,
}: {
  title: string;
  figures?: { label: string; value: string }[];
  chips?: string[];
  customText?: string;
  label?: string;
  variant?: "button" | "link";
  className?: string;
}) {
  const [status, setStatus] = useState("");

  function openWhatsApp() {
    try {
      const url = typeof window !== "undefined" ? window.location.href.split("?")[0].split("#")[0] : "";
      const text = formatWhatsAppMessage({ title, figures, chips, url, customText });
      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      setStatus("Opening WhatsApp...");
    } catch {
      setStatus("Unable to open WhatsApp.");
    }
  }

  const defaultClass = variant === "button" ? "secondary-button" : "text-link";
  return (
    <>
      <button
        type="button"
        className={className ?? defaultClass}
        onClick={openWhatsApp}
        aria-label={`Share ${title} on WhatsApp`}
      >
        {label}
      </button>
      {status ? <span className="doc-toolbar-status" role="status" aria-live="polite">{status}</span> : null}
    </>
  );
}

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
