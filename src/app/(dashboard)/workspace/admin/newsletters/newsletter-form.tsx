"use client";

import { useRef, useState } from "react";
import { sendNewsletterAction } from "./actions";
import styles from "./newsletters.module.css";

export function NewsletterForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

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
    <form ref={formRef} action={handleSubmit} className={styles.form}>
      <div className={styles.formGroup}>
        <label htmlFor="target">Target Audience</label>
        <select id="target" name="target" className={styles.select} required>
          <option value="both">Both (Waitlist & Newsletter Subscribers)</option>
          <option value="waitlist">Waitlist (Confirmed only)</option>
          <option value="newsletter">Newsletter Subscribers (Confirmed only)</option>
        </select>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="subject">Subject Line</label>
        <input type="text" id="subject" name="subject" className={styles.input} required placeholder="StimaPulse Update: ..." />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="body">Email Body (Plain Text / HTML basic)</label>
        <textarea id="body" name="body" className={styles.textarea} required rows={10} placeholder="Write your update here..."></textarea>
      </div>

      <div className={styles.actions}>
        <button type="submit" className="primary-button" disabled={status === "sending"}>
          {status === "sending" ? "Sending..." : "Send Newsletter"}
        </button>
      </div>

      {status === "success" && <div className={styles.success}>{message}</div>}
      {status === "error" && <div className={styles.error}>{message}</div>}
    </form>
  );
}
