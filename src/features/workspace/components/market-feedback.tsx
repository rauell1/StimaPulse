"use client";

import { useActionState, useState, useEffect } from "react";
import { submitMarketFeedbackAction } from "@/features/workspace/actions";
import { type SupportedMarket } from "@/features/workspace/schemas";

export function MarketFeedbackPrompt({ market }: { market: SupportedMarket }) {
  const [isOpen, setIsOpen] = useState(false);
  const [state, formAction, pending] = useActionState(submitMarketFeedbackAction, {});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (state && typeof state.error === "string" && !state.error && pending === false) {
      const t1 = setTimeout(() => setSubmitted(true), 0);
      const t2 = setTimeout(() => setIsOpen(false), 2000);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
  }, [state, pending]);

  if (market.tier === "verified") return null;

  return (
    <div style={{ marginTop: "16px", padding: "16px", background: "#fcf9f2", border: "1px solid #e5d5a8", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
      <div>
        <h4 style={{ margin: "0 0 4px", fontSize: "14px", color: "#6d5713" }}>
          {market.tier === "beta" ? `Help us verify ${market.label} data` : `Customize ${market.label} data`}
        </h4>
        <p style={{ margin: 0, fontSize: "13px", color: "#7a5a14", maxWidth: "600px" }}>
          {market.tier === "beta" 
            ? "We are currently crowd-sourcing accurate tariff and policy data for this region. See something wrong with the defaults? Let us know!"
            : "This is an unlocked region. You will need to fully configure your tariffs, but if you have local policy info, please share it!"}
        </p>
      </div>
      <button type="button" className="secondary-button" onClick={() => setIsOpen(true)}>
        Suggest Update
      </button>

      {isOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
          <div style={{ background: "#fff", borderRadius: "12px", width: "100%", maxWidth: "500px", padding: "24px", boxShadow: "0 20px 40px rgba(0,0,0,0.2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "18px" }}>Update Data for {market.label}</h3>
              <button type="button" onClick={() => setIsOpen(false)} style={{ background: "none", border: "none", fontSize: "20px", cursor: "pointer" }}>&times;</button>
            </div>
            
            {submitted ? (
              <div style={{ padding: "30px 0", textAlign: "center", color: "#2f6d55", fontWeight: "600" }}>
                Thank you! Your feedback has been recorded.
              </div>
            ) : (
              <form action={formAction} style={{ display: "grid", gap: "16px" }}>
                <input type="hidden" name="countryCode" value={market.countryCode} />
                
                <label style={{ display: "grid", gap: "6px", fontSize: "13px", fontWeight: "600" }}>
                  Current Base Tariff ({market.currency} / kWh)
                  <input type="text" name="baseTariff" placeholder={`e.g., 25.50 ${market.currency}`} style={{ padding: "8px", border: "1px solid var(--line)", borderRadius: "6px" }} />
                </label>

                <label style={{ display: "grid", gap: "6px", fontSize: "13px", fontWeight: "600" }}>
                  Net Metering Policy
                  <select name="netMetering" style={{ padding: "8px", border: "1px solid var(--line)", borderRadius: "6px" }}>
                    <option value="unknown">Unknown</option>
                    <option value="allowed">Allowed (1:1 retail credit)</option>
                    <option value="feed-in-tariff">Allowed (Wholesale/Feed-in credit)</option>
                    <option value="not-allowed">Not Allowed (Zero export mandated)</option>
                  </select>
                </label>

                <label style={{ display: "grid", gap: "6px", fontSize: "13px", fontWeight: "600" }}>
                  Additional Notes (Demand charges, BOS pricing reality checks)
                  <textarea name="notes" rows={4} placeholder="Any other corrections we should know about?" style={{ padding: "8px", border: "1px solid var(--line)", borderRadius: "6px" }} />
                </label>

                {state.error && <div style={{ color: "#a52d2d", fontSize: "13px" }}>{state.error}</div>}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                  <button type="button" className="secondary-button" onClick={() => setIsOpen(false)} disabled={pending}>Cancel</button>
                  <button type="submit" className="primary-button" disabled={pending}>
                    {pending ? "Submitting..." : "Submit Feedback"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
