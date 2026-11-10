"use client";

import { assistantErrorText } from "./error-text";
import { generateDeterministicAssistantReply } from "./deterministic-audit";

import { Fragment, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";

/** Renders `**bold**` markers in assistant text as <strong>; everything else stays plain text. */
function renderWithBold(text: string): ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((segment, index) => {
    if (segment.startsWith("**") && segment.endsWith("**") && segment.length > 4) {
      return <strong key={index}>{segment.slice(2, -2)}</strong>;
    }
    return <Fragment key={index}>{segment}</Fragment>;
  });
}

function CopyMessageButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_500);
    } catch {
      // Clipboard access can be denied by the browser; nothing to recover.
    }
  }

  return (
    <button type="button" className="assistant-copy-button" onClick={() => void handleCopy()} aria-label="Copy message">
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function FeedbackButtons() {
  const [vote, setVote] = useState<"up" | "down" | null>(null);

  return (
    <div className="assistant-feedback" role="group" aria-label="Rate this response">
      <button
        type="button"
        className="assistant-feedback-button"
        aria-pressed={vote === "up"}
        aria-label="Good response"
        onClick={() => setVote((current) => (current === "up" ? null : "up"))}
      >
        <span aria-hidden="true">{vote === "up" ? "👍" : "👍🏻"}</span>
      </button>
      <button
        type="button"
        className="assistant-feedback-button"
        aria-pressed={vote === "down"}
        aria-label="Poor response"
        onClick={() => setVote((current) => (current === "down" ? null : "down"))}
      >
        <span aria-hidden="true">{vote === "down" ? "👎" : "👎🏻"}</span>
      </button>
    </div>
  );
}

export interface PreviewAssistantContext {
  authority: "preview";
  solarKwh: number;
  demandKwh: number;
  gridImportKwh: number;
  batteryThroughputKwh: number;
  renewablePct: number | null;
  selfConsumptionPct: number | null;
  curtailedKwh: number;
  unservedKwh: number;
  pvKwp: number;
  batteryKwh: number;
  inverterKw: number;
  warnings: string[];
}

export function AssistantChat({ runId, preview, compact = false, suggestions = [], focusOnMount = false }: { runId?: string; preview?: PreviewAssistantContext; compact?: boolean; suggestions?: string[]; focusOnMount?: boolean }) {
  const [input, setInput] = useState("");
  const [localFallbacks, setLocalFallbacks] = useState<Array<{ id: string; text: string }>>([]);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  // The drawer loads this chat on first open; put the cursor in the question box then.
  useEffect(() => { if (focusOnMount) questionRef.current?.focus(); }, [focusOnMount]);
  const questionId = useId();
  const transport = useMemo(() => new DefaultChatTransport({ api: "/api/assistant", body: { ...(runId ? { runId } : {}), ...(preview ? { preview } : {}) } }), [preview, runId]);
  const { messages, sendMessage, status, error } = useChat({
    transport,
  });
  const busy = status === "submitted" || status === "streaming";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    void sendMessage({ text });
    setInput("");
  }

  return (
    <section className={`assistant-panel${compact ? " compact" : ""}`} aria-label="StimaPulse assistant">
      <div className="assistant-messages" role="log" aria-live="polite" aria-busy={busy}>
        {messages.length === 0 && <div className="assistant-welcome">{!compact && <p className="assistant-kicker">StimaPulse AI</p>}<h2>{compact ? "What would you like to understand?" : "How can I help?"}</h2><p>{preview ? "Ask about this planning preview. I will use the calculated values shown above and label them as non-authoritative." : "Ask about solar systems, battery behavior, EV charging or the selected calculation. Numerical answers come only from saved StimaPulse results."}</p>{suggestions.length > 0 && <div className="assistant-suggestions" aria-label="Suggested questions">{suggestions.map((suggestion) => <button key={suggestion} type="button" disabled={busy} onClick={() => void sendMessage({ text: suggestion })}>{suggestion}</button>)}</div>}</div>}
        {messages.map((message) => {
          const text = message.parts.filter((part) => part.type === "text").map((part) => part.text).join("\n\n");
          const isAssistant = message.role === "assistant";
          return (
            <article key={message.id} className={`assistant-message ${message.role}`}>
              <div className="assistant-message-head">
                <strong>{message.role === "user" ? "You" : "StimaPulse"}</strong>
                {text && <CopyMessageButton text={text} />}
              </div>
              {message.parts.map((part, index) => part.type === "text" ? <p key={`${message.id}-${index}`}>{renderWithBold(part.text)}</p> : null)}
              {text && (
                <div className="assistant-message-foot">
                  <CopyMessageButton text={text} />
                  {isAssistant && <FeedbackButtons />}
                </div>
              )}
            </article>
          );
        })}
        {localFallbacks.map((fb) => (
          <article key={fb.id} className="assistant-message assistant">
            <div className="assistant-message-head">
              <strong>StimaPulse Engine (Offline/Local)</strong>
              <CopyMessageButton text={fb.text} />
            </div>
            <div style={{ whiteSpace: "pre-wrap", fontSize: "var(--text-sm)", lineHeight: 1.6 }}>
              {renderWithBold(fb.text)}
            </div>
            <div className="assistant-message-foot">
              <CopyMessageButton text={fb.text} />
              <FeedbackButtons />
            </div>
          </article>
        ))}
        {busy && <p className="ws-muted" role="status">Reviewing the available information...</p>}
        {error && (
          <div className="assistant-fallback-block" style={{ display: "grid", gap: 8 }}>
            <p className="auth-error" role="alert">{assistantErrorText(error.message)}</p>
            {preview && (
              <button
                type="button"
                className="secondary-button"
                style={{ justifySelf: "start", fontSize: "var(--text-xs)", minHeight: 36, padding: "6px 14px" }}
                onClick={() => {
                  const lastUserMsg = [...messages].reverse().find(m => m.role === "user");
                  const userQuestion = lastUserMsg?.parts.find(p => p.type === "text")?.text ?? "overview";
                  const replyText = generateDeterministicAssistantReply(userQuestion, preview);
                  setLocalFallbacks((prev) => [...prev, { id: crypto.randomUUID(), text: replyText }]);
                }}
              >
                View Local Engineering Analysis
              </button>
            )}
          </div>
        )}
      </div>
      <form className="assistant-form" onSubmit={submit}>
        <label htmlFor={questionId}>Your question</label>
        <textarea 
          ref={questionRef}
          id={questionId} 
          value={input} 
          onChange={(event) => setInput(event.target.value)} 
          maxLength={2_000} 
          rows={compact ? 2 : 3} 
          placeholder="Why is this system still importing energy after sunset?" 
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (input.trim() && !busy) {
                const form = e.currentTarget.form;
                if (form) form.requestSubmit();
              }
            }
          }}
        />
        <button className="primary-button" type="submit" disabled={busy || !input.trim()}>Ask StimaPulse</button>
      </form>
      <p className="sim-basis" role="note">Questions and selected calculation details are sent to the configured AI provider. AI explanations can be incomplete. Confirm designs, standards, tariffs and equipment with qualified professionals and sourced documents.</p>
    </section>
  );
}
