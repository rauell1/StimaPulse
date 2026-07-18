"use client";

import { useState, type FormEvent } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";

export function AssistantChat({ runId }: { runId?: string }) {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/assistant", body: runId ? { runId } : undefined }),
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
    <section className="assistant-panel" aria-label="SafariCharge assistant">
      <div className="assistant-messages" aria-live="polite">
        {messages.length === 0 && <div className="assistant-welcome"><h2>How can I help?</h2><p>Ask about solar systems, battery behavior, EV charging or the selected calculation. Numerical answers come only from saved SafariCharge results.</p></div>}
        {messages.map((message) => <article key={message.id} className={`assistant-message ${message.role}`}><strong>{message.role === "user" ? "You" : "SafariCharge"}</strong>{message.parts.map((part, index) => part.type === "text" ? <p key={`${message.id}-${index}`}>{part.text}</p> : null)}</article>)}
        {busy && <p className="ws-muted" role="status">Reviewing the available information...</p>}
        {error && <p className="auth-error" role="alert">The assistant could not respond. Confirm that Vercel AI Gateway is configured and try again.</p>}
      </div>
      <form className="assistant-form" onSubmit={submit}>
        <label htmlFor="assistant-question">Your question</label>
        <textarea id="assistant-question" value={input} onChange={(event) => setInput(event.target.value)} maxLength={2_000} rows={3} placeholder="Why is this system still importing energy after sunset?" />
        <button className="primary-button" type="submit" disabled={busy || !input.trim()}>Ask SafariCharge</button>
      </form>
      <p className="sim-basis" role="note">Questions and selected calculation details are sent to the configured AI provider. AI explanations can be incomplete. Confirm designs, standards, tariffs and equipment with qualified professionals and sourced documents.</p>
    </section>
  );
}
