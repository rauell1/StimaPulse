"use client";

import { useActionState, useState, useEffect, useId, useRef } from "react";
import { submitMarketFeedbackAction } from "@/features/workspace/actions";
import { type SupportedMarket } from "@/features/workspace/schemas";

export function MarketFeedbackPrompt({ market }: { market: SupportedMarket }) {
  const [isOpen, setIsOpen] = useState(false);
  const [state, formAction, pending] = useActionState(submitMarketFeedbackAction, {});
  const [submitted, setSubmitted] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (state && typeof state.error === "string" && !state.error && pending === false) {
      const t1 = setTimeout(() => setSubmitted(true), 0);
      const t2 = setTimeout(() => setIsOpen(false), 2000);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
  }, [state, pending]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  if (market.tier === "verified") return null;

  return (
    <aside className="market-feedback" aria-labelledby={`${titleId}-prompt`}>
      <div className="market-feedback-copy">
        <h3 id={`${titleId}-prompt`}>
          {market.tier === "beta" ? `Help us verify ${market.label} data` : `Customize ${market.label} data`}
        </h3>
        <p>
          {market.tier === "beta"
            ? "Regional tariff and policy values are awaiting independent review. Submit a correction if you have a current source."
            : "This market requires organization-supplied tariffs and constraints. Share a sourced correction for future review."}
        </p>
      </div>
      <button type="button" className="secondary-button" onClick={() => { setSubmitted(false); setIsOpen(true); }}>
        Suggest a correction
      </button>

      <dialog
        ref={dialogRef}
        className="workspace-dialog"
        aria-labelledby={titleId}
        onClose={() => setIsOpen(false)}
      >
        <div className="workspace-dialog-inner">
          <div className="workspace-dialog-header">
            <h2 id={titleId}>Suggest a {market.label} data correction</h2>
            <button className="dialog-close" type="button" onClick={() => setIsOpen(false)} aria-label="Close correction form">
              <span aria-hidden="true">&times;</span>
            </button>
          </div>

            {submitted ? (
              <div className="dialog-success" role="status">
                Thank you. Your correction has been recorded for review.
              </div>
            ) : (
              <form action={formAction} className="dialog-form">
                <input type="hidden" name="countryCode" value={market.countryCode} />

                <label>
                  Current base tariff ({market.currency}/kWh)
                  <input autoFocus inputMode="decimal" type="text" name="baseTariff" placeholder={`For example, 25.50 ${market.currency}`} />
                </label>

                <label>
                  Net-metering policy
                  <select name="netMetering">
                    <option value="unknown">Unknown</option>
                    <option value="allowed">Allowed, retail credit</option>
                    <option value="feed-in-tariff">Allowed, feed-in credit</option>
                    <option value="not-allowed">Not allowed or zero export required</option>
                  </select>
                </label>

                <label>
                  Source and additional notes
                  <textarea name="notes" rows={4} placeholder="Include the utility, regulator, effective date, source URL, demand charges, or other evidence." />
                </label>

                {state.error && <p className="form-error" role="alert">{state.error}</p>}

                <div className="dialog-actions">
                  <button type="button" className="secondary-button" onClick={() => setIsOpen(false)} disabled={pending}>Cancel</button>
                  <button type="submit" className="primary-button" disabled={pending} aria-busy={pending}>
                    {pending ? "Submitting…" : "Submit correction"}
                  </button>
                </div>
              </form>
            )}
        </div>
      </dialog>
    </aside>
  );
}
