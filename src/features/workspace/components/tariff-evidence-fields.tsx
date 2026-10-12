"use client";

import Link from "next/link";
import { useState } from "react";
import { FieldError } from "./field-feedback";
import styles from "./tariff-evidence-fields.module.css";

export interface TariffEvidencePreset {
  label: string;
  priceSummary: string;
  sourceUrl: string;
  reviewedAt: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export function TariffEvidenceFields({
  preset,
  changeTariffHref,
}: {
  preset?: TariffEvidencePreset | null;
  changeTariffHref?: string;
}) {
  const [useCustomSource, setUseCustomSource] = useState(!preset);
  const [reviewed, setReviewed] = useState(false);
  const [custom, setCustom] = useState({ tariffSourceUrl: "", tariffReviewedAt: "", tariffEffectiveFrom: "", tariffEffectiveTo: "" });
  function edit(key: keyof typeof custom, value: string) { setCustom(previous => ({ ...previous, [key]: value })); setReviewed(false); }

  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Confirm your electricity price</legend>
      {preset && !useCustomSource ? (
        <div className={styles.confirmationCard}>
          <div>
            <p className={styles.selectedLabel}>We are using {preset.label}</p>
            <p className={styles.price}>{preset.priceSummary}</p>
            <p className={styles.description}>Check that this matches your latest KPLC bill before calculating.</p>
          </div>
          <div className={styles.actions}>
            <label className={styles.confirmation}>
              <input name="tariffReviewed" type="checkbox" required checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
              <span>Matches my bill</span>
            </label>
            {changeTariffHref ? <Link className={styles.secondaryAction} href={changeTariffHref}>Change tariff</Link> : null}
          </div>
          <button className={styles.textAction} type="button" onClick={() => { setUseCustomSource(true); setReviewed(false); }}>
            Use my own bill or price schedule
          </button>
          <input name="tariffSourceUrl" type="hidden" value={preset.sourceUrl} />
          <input name="tariffReviewedAt" type="hidden" value={preset.reviewedAt} />
          <input name="tariffEffectiveFrom" type="hidden" value={preset.effectiveFrom} />
          <input name="tariffEffectiveTo" type="hidden" value={preset.effectiveTo ?? ""} />
          <FieldError name="tariffReviewed" />
        </div>
      ) : (
        <div className={styles.customPanel}>
          <div className={styles.customHeading}>
            <div>
              <p className={styles.selectedLabel}>Use my own bill or price schedule</p>
              <p className={styles.description}>Add the source so this calculation can be checked later.</p>
            </div>
            {preset ? <button className={styles.textAction} type="button" onClick={() => { setUseCustomSource(false); setReviewed(false); }}>Use selected KPLC tariff</button> : null}
          </div>
          <div className={styles.grid}>
            <label className={`${styles.field} ${styles.source}`}>
              <span>Link to the bill or price schedule</span>
              <input name="tariffSourceUrl" value={custom.tariffSourceUrl} onChange={event => edit("tariffSourceUrl", event.target.value)} type="url" required />
              <FieldError name="tariffSourceUrl" />
            </label>
            <label className={styles.field}>
              <span>Date checked</span>
              <input name="tariffReviewedAt" value={custom.tariffReviewedAt} onChange={event => edit("tariffReviewedAt", event.target.value)} type="date" required />
              <FieldError name="tariffReviewedAt" />
            </label>
            <label className={styles.field}>
              <span>Prices apply from</span>
              <input name="tariffEffectiveFrom" value={custom.tariffEffectiveFrom} onChange={event => edit("tariffEffectiveFrom", event.target.value)} type="date" required />
              <FieldError name="tariffEffectiveFrom" />
            </label>
            <label className={styles.field}>
              <span>Valid until (if shown)</span>
              <input name="tariffEffectiveTo" value={custom.tariffEffectiveTo} onChange={event => edit("tariffEffectiveTo", event.target.value)} type="date" />
              <FieldError name="tariffEffectiveTo" />
            </label>
            <label className={styles.checkbox}>
              <input name="tariffReviewed" type="checkbox" required checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
              <span>I checked these prices and the currency against this source.</span>
              <FieldError name="tariffReviewed" />
            </label>
          </div>
        </div>
      )}
    </fieldset>
  );
}
