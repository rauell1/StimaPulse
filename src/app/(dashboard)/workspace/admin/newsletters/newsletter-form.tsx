"use client";

import { useRef, useState } from "react";
import { sendNewsletterAction } from "./actions";
import styles from "./newsletters.module.css";

export function NewsletterForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  // Sending cannot be undone, so say exactly who receives it first. This runs
  // in onSubmit so cancelling stops the action before React resets the form.
  function confirmSend(event: React.FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget);
    const audience = { both: "everyone on the confirmed legacy waitlist and every newsletter subscriber", waitlist: "everyone on the confirmed legacy waitlist", newsletter: "every newsletter subscriber" }[String(formData.get("target"))] ?? "the selected audience";
    if (!window.confirm(`Email "${String(formData.get("subject") ?? "").trim()}" to ${audience} now? This cannot be undone.`)) event.preventDefault();
  }

  async function handleSubmit(formData: FormData) {
    setStatus("sending");
    setMessage("");

    const result = await sendNewsletterAction(formData);
    
    if (result.error) {
      setStatus("error");
      setMessage(result.error);
    } else if (result.success) {
      setStatus("success");
      setMessage(`Newsletter successfully sent to ${result.count} recipients!`);
      formRef.current?.reset();
    }
  }

  return (
    <form ref={formRef} action={handleSubmit} onSubmit={confirmSend} className={styles.form}>
      <div className={styles.formGroup}>
        <label htmlFor="target">Who receives it</label>
        <select id="target" name="target" className={styles.select} required>
          <option value="both">Legacy waitlist and newsletter subscribers</option>
          <option value="waitlist">Legacy waitlist (confirmed only)</option>
          <option value="newsletter">Newsletter subscribers (confirmed only)</option>
        </select>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="subject">Subject</label>
        <input type="text" id="subject" name="subject" className={styles.input} required placeholder="StimaPulse Update: ..." />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="body">Message <small className="field-hint">Plain text; basic HTML is allowed</small></label>
        <textarea id="body" name="body" className={styles.textarea} required rows={10} placeholder="Write your update here..."></textarea>
      </div>

      <div className={styles.actions}>
        <button type="submit" className="primary-button" disabled={status === "sending"}>
          {status === "sending" ? "Sending..." : "Send newsletter"}
        </button>
      </div>

      {status === "success" && <div className={styles.success}>{message}</div>}
      {status === "error" && <div className={styles.error}>{message}</div>}
    </form>
  );
}
