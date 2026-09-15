"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AssistantChat } from "./assistant-chat";

export function AssistantWidget() {
  const searchParams = useSearchParams();
  const runId = searchParams.get("run") ?? undefined;
  const autoOpen = Boolean(runId || searchParams.get("ai") === "true");
  const [userToggled, setUserToggled] = useState<boolean | null>(null);
  const [expanded, setExpanded] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isOpen = userToggled ?? autoOpen;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    const handler = () => {
      setUserToggled(true);
    };
    window.addEventListener("safari-ai-ask", handler);
    return () => window.removeEventListener("safari-ai-ask", handler);
  }, []);

  return (
    <>
      <button
        type="button"
        className="assistant-trigger no-print"
        onClick={() => setUserToggled(!isOpen)}
        aria-expanded={isOpen}
        aria-controls="assistant-dialog"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
        <span>{isOpen ? "Close assistant" : "SafariCharge AI"}</span>
      </button>

      <dialog
        ref={dialogRef}
        id="assistant-dialog"
        className={`assistant-drawer no-print${expanded ? " expanded" : ""}`}
        aria-labelledby={titleId}
        onClose={() => setUserToggled(false)}
      >
        <header className="assistant-drawer-header">
          <div>
            <span className="assistant-status-dot" aria-hidden="true" />
            <h2 id={titleId}>SafariCharge AI</h2>
            <small>Assistant</small>
          </div>
          <div className="assistant-drawer-header-actions">
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              aria-label={expanded ? "Minimize assistant panel" : "Maximize assistant panel"}
              aria-pressed={expanded}
            >
              <span aria-hidden="true">{expanded ? "⤡" : "⤢"}</span>
            </button>
            <button type="button" onClick={() => setUserToggled(false)} aria-label="Close assistant panel">
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </header>
        <div className="assistant-drawer-body">
          <AssistantChat
            runId={runId}
            compact
            suggestions={[
              "Why is the battery discharging at 19:00?",
              "How is LCOE calculated?",
              "What cable size is recommended?",
            ]}
          />
        </div>
      </dialog>
    </>
  );
}
