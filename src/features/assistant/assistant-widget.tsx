"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";

// The chat (and the AI SDK it needs) loads the first time the drawer opens,
// so it is not part of every workspace page's first load.
const AssistantChat = dynamic(() => import("./assistant-chat").then((module) => module.AssistantChat), {
  ssr: false,
  loading: () => <p className="assistant-loading" role="status">Loading StimaPulse AI…</p>,
});
import { LogoMark } from "@/features/brand/logo";
import { useAssistantPreview } from "./live-context";

const GENERAL_SUGGESTIONS = [
  "How does a battery decide when to discharge?",
  "How is LCOE calculated?",
  "What affects solar payback the most?",
];
const RUN_SUGGESTIONS = [
  "Summarise this result in plain language",
  "Why is the battery discharging at 19:00?",
  "What are the main risks in this design?",
];
const DESIGN_SUGGESTIONS = [
  "Is this design worth the investment?",
  "Why does the site still import from the grid?",
  "How could I shorten the payback?",
];

export function AssistantWidget() {
  const searchParams = useSearchParams();
  const runId = searchParams.get("run") ?? undefined;
  // A saved run in the URL is the authority; otherwise use the design the
  // Studio currently has on screen, if any.
  const livePreview = useAssistantPreview();
  const preview = runId ? undefined : livePreview ?? undefined;
  // Opens only when asked (?ai=true). ?run alone also marks a calculation the
  // project page is following, and must not cover its progress screen.
  const autoOpen = searchParams.get("ai") === "true";
  // A manual open or close applies to the URL it happened on, so following an
  // "Ask StimaPulse AI" link later opens the drawer again.
  const urlKey = searchParams.toString();
  const [toggle, setToggle] = useState<{ open: boolean; urlKey: string } | null>(null);
  const userToggled = toggle && toggle.urlKey === urlKey ? toggle.open : null;
  // Read the live URL so handlers registered once never keep a stale key.
  const setUserToggled = (open: boolean) => setToggle({ open, urlKey: new URLSearchParams(window.location.search).toString() });
  const [expanded, setExpanded] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isOpen = userToggled ?? autoOpen;
  // Keep the conversation mounted once opened, so closing does not lose it.
  const [chatLoaded, setChatLoaded] = useState(isOpen);
  if (isOpen && !chatLoaded) setChatLoaded(true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
      // Start in the question box rather than on the maximize button.
      dialog.querySelector<HTMLTextAreaElement>(".assistant-form textarea")?.focus();
    }
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    const handler = (event: Event) => {
      setUserToggled(true);
      const query = (event as CustomEvent<{ query?: string }>).detail?.query;
      if (query) {
        window.setTimeout(() => {
          const textarea = dialogRef.current?.querySelector<HTMLTextAreaElement>(".assistant-form textarea");
          if (textarea) {
            const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
            setter?.call(textarea, query);
            textarea.dispatchEvent(new Event("input", { bubbles: true }));
            textarea.focus();
          }
        }, 120);
      }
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
        <LogoMark size={18} stroke="currentColor" />
        <span>{isOpen ? "Close assistant" : "StimaPulse AI"}</span>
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
            <h2 id={titleId}>StimaPulse AI</h2>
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
          {chatLoaded && <AssistantChat
            runId={runId}
            preview={preview}
            compact
            focusOnMount
            suggestions={runId ? RUN_SUGGESTIONS : preview ? DESIGN_SUGGESTIONS : GENERAL_SUGGESTIONS}
          />}
        </div>
      </dialog>
    </>
  );
}
