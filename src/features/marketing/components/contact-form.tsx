"use client";

import { FormEvent, useRef, useState } from "react";
import styles from "../public.module.css";
import { trackConversion } from "@/features/privacy-consent/engine/track-conversion";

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
      trackConversion("contact_request");
      setMessage("Thank you. We have received your message and will reply shortly.");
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
        <label htmlFor="organizationName">Business name</label>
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
        <label htmlFor="projectLocation">Location (town and county)</label>
        <input id="projectLocation" name="projectLocation" type="text" required />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="projectType">Type of business</label>
        <select id="projectType" name="projectType" required>
          <option value="">Choose one</option>
          <option value="shop_office">Shop or office</option>
          <option value="hotel_lodge">Hotel or lodge</option>
          <option value="factory_workshop">Factory or workshop</option>
          <option value="farm_agribusiness">Farm or agribusiness</option>
          <option value="school_campus">School or clinic</option>
          <option value="fleet">Fleet or EV charging</option>
          <option value="other">Other</option>
        </select>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="projectStage">Where are you now?</label>
        <select id="projectStage" name="projectStage" required>
          <option value="">Choose one</option>
          <option value="exploratory">Just exploring or budgeting</option>
          <option value="planning">Planning a system</option>
          <option value="rfq_ready">Reviewing a proposal or quote</option>
        </select>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="mainDecision">What do you want to decide?</label>
        <textarea id="mainDecision" name="mainDecision" rows={3} placeholder="e.g. Is solar worth it for our shop? How much backup do we need? Which system size fits our bill?" required />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="hasRfq">Do you already have a supplier quote?</label>
        <select id="hasRfq" name="hasRfq" required>
          <option value="">Choose one</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </div>
      
      <div className={styles.formGroup}>
        <label htmlFor="preferredFollowUp">Preferred follow-up method</label>
        <select id="preferredFollowUp" name="preferredFollowUp" required>
          <option value="email">Email</option>
          <option value="video_call">Video or phone call</option>
        </select>
      </div>

      <p className={styles.formConsent}>
        By submitting this form, you consent to StimaPulse processing this information to respond to your request. If you have electricity bills or other documents to share, we will send a secure upload link after we reply. Please do not submit confidential documents via this form.
      </p>

      <button
        className="primary-button"
        type="submit"
        disabled={status === "sending"}
        aria-busy={status === "sending"}
      >
        {status === "sending" ? "Sending…" : "Send my question"}
      </button>

      {status === "error" && (
        <p className="form-error" role="alert" aria-live="polite">
          {message}
        </p>
      )}
    </form>
  );
}
