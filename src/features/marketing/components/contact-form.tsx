"use client";

import { FormEvent, useRef, useState } from "react";
import styles from "../public.module.css";

type Status = "idle" | "sending" | "done" | "error";

export function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    
    const formData = new FormData(event.currentTarget);
    const data = Object.fromEntries(formData.entries());

    if (!data.email || !String(data.email).trim()) {
      setStatus("error");
      setMessage("Work email is required.");
      return;
    }

    inFlight.current = true;
    setStatus("sending");
    setMessage("");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setStatus("error");
        setMessage(body?.error?.message ?? "Something went wrong. Please try again.");
        return;
      }
      
      setStatus("done");
      setMessage("Thank you. We have received your assessment request and will follow up shortly.");
    } catch {
      setStatus("error");
      setMessage("We couldn't reach the server. Please try again.");
    } finally {
      inFlight.current = false;
    }
  }

  if (status === "done") {
    return (
      <div className={styles.disclosure} role="status" aria-live="polite">
        <h2>Request received</h2>
        <p>{message}</p>
      </div>
    );
  }

  return (
    <form className={styles.contactForm} onSubmit={handleSubmit} noValidate={false}>
      <div className={styles.formGroup}>
        <label htmlFor="organizationName">Organization name</label>
        <input id="organizationName" name="organizationName" type="text" required />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" required />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="role">Your role</label>
        <input id="role" name="role" type="text" required />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="projectLocation">Project location (Country/Region)</label>
        <input id="projectLocation" name="projectLocation" type="text" required />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="projectType">Project type</label>
        <select id="projectType" name="projectType" required>
          <option value="">Select project type...</option>
          <option value="school_campus">School or Campus</option>
          <option value="fleet">Fleet Electrification</option>
          <option value="commercial">Commercial Facility</option>
          <option value="other">Other</option>
        </select>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="projectStage">Current project stage</label>
        <select id="projectStage" name="projectStage" required>
          <option value="">Select current stage...</option>
          <option value="exploratory">Early exploration / Budgeting</option>
          <option value="planning">Active planning</option>
          <option value="rfq_ready">RFQ or Supplier proposals ready</option>
        </select>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="mainDecision">Main decision required</label>
        <textarea id="mainDecision" name="mainDecision" rows={3} placeholder="e.g. Need to compare two supplier proposals, or need to verify if our transformer can handle EV charging..." required />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="hasRfq">Do you have an existing RFQ or supplier quotation?</label>
        <select id="hasRfq" name="hasRfq" required>
          <option value="">Please select...</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </div>
      
      <div className={styles.formGroup}>
        <label htmlFor="preferredFollowUp">Preferred follow-up method</label>
        <select id="preferredFollowUp" name="preferredFollowUp" required>
          <option value="email">Email</option>
          <option value="video_call">Video Call</option>
        </select>
      </div>

      <p className={styles.formConsent}>
        By submitting this form, you consent to SafariCharge processing this information to respond to your request. If you have an RFQ or supplier quotation documents, we will provide a secure upload link after initial contact. Please do not submit confidential documents via this form.
      </p>

      <button
        className="primary-button"
        type="submit"
        disabled={status === "sending"}
        aria-busy={status === "sending"}
      >
        {status === "sending" ? "Sending…" : "Request assessment"}
      </button>

      {status === "error" && (
        <p className="form-error" role="alert" aria-live="polite">
          {message}
        </p>
      )}
    </form>
  );
}
