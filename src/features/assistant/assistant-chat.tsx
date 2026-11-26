"use client";

import { assistantErrorText } from "./error-text";
import { generateDeterministicAssistantReply } from "./deterministic-audit";
import { previewHeadline, type PreviewAssistantContext } from "./preview-context";

export type { PreviewAssistantContext };

import { Fragment, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, getToolName, isToolUIPart } from "ai";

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

function formatToolNumber(value: unknown, decimals = 1): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "-";
  return value.toLocaleString("en-KE", { maximumFractionDigits: decimals });
}

function renderStructuredToolOutput(toolName: string, output: unknown): ReactNode {
  if (!output || typeof output !== "object") return <pre>{JSON.stringify(output, null, 2)}</pre>;
  const data = output as Record<string, unknown>;

  if (toolName === "calculateSolarBessSystem" && data.pv && data.inverter && data.battery) {
    const pv = data.pv as Record<string, unknown>;
    const inv = data.inverter as Record<string, unknown>;
    const bat = data.battery as Record<string, unknown>;
    const cost = (data.estimatedCost ?? {}) as Record<string, unknown>;
    const currency = String(data.currency ?? "KES");
    const bom = Array.isArray(data.bom) ? (data.bom as Array<Record<string, unknown>>) : [];
    const totalMajor = typeof cost.totalMajor === "number" ? cost.totalMajor : typeof cost.total === "number" ? cost.total : null;

    return (
      <div className="assistant-tool-body">
        <dl className="assistant-tool-grid">
          <div><dt>Solar PV</dt><dd>{formatToolNumber(pv.capacityKwp)} kWp ({formatToolNumber(pv.panelCount, 0)} panels)</dd></div>
          <div><dt>Inverter</dt><dd>{String(inv.brand ?? "")} {String(inv.model ?? "")} ({formatToolNumber(inv.acCapacityKw)} kW)</dd></div>
          <div><dt>Battery BESS</dt><dd>{formatToolNumber(bat.usableKwh)} kWh usable ({formatToolNumber(bat.modules, 0)} modules)</dd></div>
          {totalMajor !== null && <div><dt>Indicative total</dt><dd>{currency} {formatToolNumber(totalMajor, 0)}</dd></div>}
        </dl>
        {bom.length > 0 && (
          <div className="assistant-tool-table-wrap">
            <table className="assistant-tool-table">
              <thead><tr><th>Item</th><th>Qty</th><th>Total ({currency})</th></tr></thead>
              <tbody>
                {bom.slice(0, 8).map((line, index) => (
                  <tr key={index}>
                    <td>{String(line.item ?? line.category ?? "")}</td>
                    <td>{formatToolNumber(line.quantity, 0)} {String(line.unit ?? "")}</td>
                    <td>{formatToolNumber(line.total, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (toolName === "calculateCableSizingIEC" && typeof data.recommendedCrossSectionMm2 === "number") {
    const factors = (data.correctionFactors ?? {}) as Record<string, unknown>;
    return (
      <div className="assistant-tool-body">
        <dl className="assistant-tool-grid">
          <div><dt>Cross-section</dt><dd>{formatToolNumber(data.recommendedCrossSectionMm2, 1)} mm2 Copper</dd></div>
          <div><dt>Voltage drop</dt><dd>{formatToolNumber(data.voltageDropPct, 2)}% ({formatToolNumber(data.voltageDropV, 2)} V)</dd></div>
          <div><dt>Derated ampacity</dt><dd>{formatToolNumber(data.deratedAmpacityA, 1)} A</dd></div>
          <div><dt>Factors (Ca x Cg)</dt><dd>{formatToolNumber(factors.ambientCa, 2)} x {formatToolNumber(factors.groupingCg, 2)}</dd></div>
        </dl>
        {typeof data.disclaimer === "string" && <p className="assistant-tool-note">{data.disclaimer}</p>}
      </div>
    );
  }

  if (toolName === "queryCatalogPricing" && Array.isArray(data.items)) {
    const items = data.items as Array<Record<string, unknown>>;
    const currency = String(data.currency ?? "KES");
    return (
      <div className="assistant-tool-body">
        {items.length === 0 ? (
          <p className="assistant-tool-note">No matching items in the active catalog.</p>
        ) : (
          <div className="assistant-tool-table-wrap">
            <table className="assistant-tool-table">
              <thead><tr><th>Product</th><th>Rating</th><th>Catalog price ({currency})</th></tr></thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td>{String(item.item ?? `${item.brand ?? ""} ${item.model ?? ""}`).trim()}</td>
                    <td>{item.capacity !== undefined ? `${formatToolNumber(item.capacity)} ${String(item.unit ?? "")}` : "-"}</td>
                    <td>{formatToolNumber(item.price, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (toolName === "searchEngineeringStandards" && Array.isArray(data.results)) {
    const results = data.results as Array<Record<string, unknown>>;
    return (
      <div className="assistant-tool-body">
        {results.length === 0 ? (
          <p className="assistant-tool-note">No indexed organization sources matched this query.</p>
        ) : (
          <ul className="assistant-tool-citations">
            {results.map((item, index) => (
              <li key={index}>
                <strong>{String(item.sourceTitle ?? "Source")}</strong>
                {item.pageStart ? ` (p. ${String(item.pageStart)})` : ""}
                {item.section ? ` - ${String(item.section)}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return <pre>{JSON.stringify(output, null, 2)}</pre>;
}

function ToolInvocationCard({ part }: { part: Parameters<typeof isToolUIPart>[0] }) {
  if (!isToolUIPart(part)) return null;
  const toolName = getToolName(part);
  const label = toolName === "calculateSolarBessSystem"
    ? "Solar & battery sizing"
    : toolName === "calculateCableSizingIEC"
      ? "IEC 60364 cable sizing"
      : toolName === "queryCatalogPricing"
        ? "Catalog pricing"
        : toolName === "searchEngineeringStandards"
          ? "Engineering standards search"
          : "Engineering tool";
  const output = part.state === "output-available" ? part.output : undefined;
  const error = part.state === "output-error" ? part.errorText : undefined;
  const status = output !== undefined ? "Complete" : error ? "Unavailable" : "In progress";

  return (
    <details className="assistant-tool-card" open={output !== undefined || Boolean(error)}>
      <summary><strong>{label}</strong><span>{status}</span></summary>
      {error
        ? <p role="status">{error}</p>
        : output !== undefined
          ? renderStructuredToolOutput(toolName, output)
          : <p role="status">Running the validated StimaPulse tool...</p>}
    </details>
  );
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

  /** When the AI service fails, answer the last question from the calculated design. */
  function answerFromCalculation() {
    const lastQuestion = [...messages].reverse().find((message) => message.role === "user");
    const question = lastQuestion?.parts.find((part) => part.type === "text")?.text ?? "overview";
    // Asking twice gives the same answer, so keep one per question.
    const id = `local-${lastQuestion?.id ?? "overview"}`;
    setLocalFallbacks((current) => current.some((item) => item.id === id) ? current : [...current, { id, text: generateDeterministicAssistantReply(question, preview) }]);
  }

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
        {messages.length === 0 && <div className="assistant-welcome">{!compact && <p className="assistant-kicker">StimaPulse AI</p>}<h2>{compact ? "What would you like to understand?" : "How can I help?"}</h2><p>{preview ? "Ask about the design on screen. I answer from its calculated results, which stay an estimate until the project is saved and calculated." : "Ask about solar systems, battery behavior, EV charging or the selected calculation. Numerical answers come only from saved StimaPulse results."}</p>{suggestions.length > 0 && <div className="assistant-suggestions" aria-label="Suggested questions">{suggestions.map((suggestion) => <button key={suggestion} type="button" disabled={busy} onClick={() => void sendMessage({ text: suggestion })}>{suggestion}</button>)}</div>}</div>}
        {messages.map((message) => {
          const text = message.parts.filter((part) => part.type === "text").map((part) => part.text).join("\n\n");
          const isAssistant = message.role === "assistant";
          return (
            <article key={message.id} className={`assistant-message ${message.role}`}>
              <div className="assistant-message-head">
                <strong>{message.role === "user" ? "You" : "StimaPulse"}</strong>
                {text && <CopyMessageButton text={text} />}
              </div>
              {message.parts.map((part, index) => part.type === "text"
                ? <p key={`${message.id}-${index}`}>{renderWithBold(part.text)}</p>
                : isToolUIPart(part)
                  ? <ToolInvocationCard key={`${message.id}-${index}`} part={part} />
                  : null)}
              {text && (
                <div className="assistant-message-foot">
                  <CopyMessageButton text={text} />
                  {isAssistant && <FeedbackButtons />}
                </div>
              )}
            </article>
          );
        })}
        {localFallbacks.map((fallback) => (
          <article key={fallback.id} className="assistant-message assistant assistant-message-local">
            <div className="assistant-message-head">
              <strong>StimaPulse calculation</strong>
              <span className="assistant-local-tag">No AI used</span>
            </div>
            <p>{renderWithBold(fallback.text)}</p>
            <div className="assistant-message-foot">
              <CopyMessageButton text={fallback.text} />
            </div>
          </article>
        ))}
        {busy && <p className="ws-muted" role="status">Reviewing the available information...</p>}
        {error && (
          <div className="assistant-fallback">
            <p className="auth-error" role="alert">{assistantErrorText(error.message)}</p>
            {preview && (
              <button type="button" className="secondary-button assistant-fallback-button" onClick={answerFromCalculation}>
                Answer from the calculated results instead
              </button>
            )}
          </div>
        )}
      </div>
      {preview && (
        <p className="assistant-context" role="note">
          <span className="assistant-context-dot" aria-hidden="true" />
          <span>Answering from the design on screen: <strong>{previewHeadline(preview)}</strong></span>
        </p>
      )}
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
