"use client";

import Link from "next/link";
import { useState } from "react";

export function EstimatorWidget() {
  const [bill, setBill] = useState("");

  const num = parseFloat(bill.replace(/[^\d.]/g, ""));
  const hasResult = Number.isFinite(num) && num > 0;
  const low = Math.round(num * 0.55).toLocaleString();
  const high = Math.round(num * 0.70).toLocaleString();

  return (
    <div className="estimator">
      <label htmlFor="bill-est">
        <span>Your monthly electricity and fuel bill, in your local currency</span>
        <input
          id="bill-est"
          type="text"
          inputMode="numeric"
          placeholder="e.g. 150,000"
          value={bill}
          onChange={(e) => setBill(e.target.value)}
          autoComplete="off"
        />
      </label>
      {hasResult && (
        <p className="estimator-result">
          A suitable solar system may reduce that bill by about <strong>{low} to {high}</strong> per month.
          <small>This is a quick guide, not a quote. Your full result will use your location and energy use.</small>
        </p>
      )}
      <div className="estimator-actions">
        <Link className="primary-button" href="#waitlist">
          {hasResult ? <>Get your full estimate <span>→</span></> : <>Join the waitlist <span>→</span></>}
        </Link>
        <Link className="text-link" href="#how-it-works">See how it works <span>↓</span></Link>
      </div>
    </div>
  );
}
