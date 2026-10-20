"use client";

import Link from "next/link";
import { useState } from "react";
import { FieldError } from "./field-feedback";
import styles from "./tariff-evidence-fields.module.css";

export interface TariffEvidencePreset {
  label: string;
  /** Utility that publishes the tariff, e.g. "Kenya Power (KPLC)". */
  utility?: string;
  priceSummary: string;
  sourceUrl: string;
  reviewedAt: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export function TariffEvidenceFields({
  preset,
  changeTariffHref,
  uploadHint = "No web link? Describe the bill above and keep a photo of it with your project documents.",
  defaultEffectiveFrom = "",
}: {
  preset?: TariffEvidencePreset | null;
  changeTariffHref?: string;
  /** Where a photo or scan of a paper bill can be added. */
  uploadHint?: string;
  /** The bill month when it is known (YYYY-MM-DD), used to prefill "Prices apply from". */
  defaultEffectiveFrom?: string;
}) {
  const [useCustomSource, setUseCustomSource] = useState(!preset);
  const [reviewed, setReviewed] = useState(false);
  // Today in UTC: the server rejects review dates after its own UTC date.
  const [custom, setCustom] = useState(() => ({ tariffSourceDescription: "", tariffSourceUrl: "", tariffReviewedAt: new Date().toISOString().slice(0, 10), tariffEffectiveFrom: defaultEffectiveFrom, tariffEffectiveTo: "" }));
  // Editing the source clears the confirmation; say so instead of doing it silently.
  const [untickedByEdit, setUntickedByEdit] = useState(false);
  function edit(key: keyof typeof custom, value: string) {
    setCustom(previous => ({ ...previous, [key]: value }));
    if (reviewed) setUntickedByEdit(true);
    setReviewed(false);
  }
  function confirm(checked: boolean) { setReviewed(checked); if (checked) setUntickedByEdit(false); }

  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Confirm your electricity price</legend>
      {preset && !useCustomSource ? (
        <div className={styles.confirmationCard}>
          <div className={styles.tariffDetails}>
            <div className={styles.badgeRow}>
              <span className={styles.tariffBadge}>Official schedule</span>
              {preset.utility ? <span className={styles.utilityTag}>{preset.utility}</span> : null}
            </div>
            <p className={styles.selectedLabel}>{preset.label}</p>
            <p className={styles.price}>{preset.priceSummary}</p>
            <p className={styles.description}>Check that this matches your latest {preset.utility ? `${preset.utility} ` : ""}electricity bill before calculating.</p>
          </div>
          <div className={styles.divider} />
          <div className={styles.actions}>
            <label className={`${styles.confirmation}${reviewed ? ` ${styles.isConfirmed}` : ""}`}>
              <input name="tariffReviewed" type="checkbox" required data-missing-label="Tick that the price matches your bill" checked={reviewed} onChange={event => confirm(event.target.checked)} />
              <span>Matches my bill</span>
            </label>
            <div className={styles.auxActions}>
              {changeTariffHref ? <Link className={styles.secondaryAction} href={changeTariffHref}>Change tariff</Link> : null}
              <button className={styles.textAction} type="button" onClick={() => { setUseCustomSource(true); setReviewed(false); }}>
                Use my own bill or price schedule
              </button>
            </div>
          </div>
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
              <p className={styles.description}>Say where these prices came from so this calculation can be checked later.</p>
            </div>
            {preset ? <button className={styles.textAction} type="button" onClick={() => { setUseCustomSource(false); setReviewed(false); }}>Use the selected tariff</button> : null}
          </div>
          <div className={styles.grid}>
            <label className={`${styles.field} ${styles.source}`}>
              <span>Where the prices come from</span>
              <input name="tariffSourceDescription" data-missing-label="Where the prices come from" value={custom.tariffSourceDescription} onChange={event => edit("tariffSourceDescription", event.target.value)} type="text" maxLength={200} required placeholder="e.g. KPLC bill for September 2026, account ending 1234" />
              <FieldError name="tariffSourceDescription" />
            </label>
            <label className={`${styles.field} ${styles.source}`}>
              <span>Link to the bill or price schedule (optional)</span>
              <input name="tariffSourceUrl" value={custom.tariffSourceUrl} onChange={event => edit("tariffSourceUrl", event.target.value)} type="url" />
              <small className={styles.description}>{uploadHint}</small>
              <FieldError name="tariffSourceUrl" />
            </label>
            <label className={styles.field}>
              <span>Date checked</span>
              <input name="tariffReviewedAt" data-missing-label="Date checked" value={custom.tariffReviewedAt} onChange={event => edit("tariffReviewedAt", event.target.value)} type="date" required />
              <FieldError name="tariffReviewedAt" />
            </label>
            <label className={styles.field}>
              <span>Prices apply from</span>
              <input name="tariffEffectiveFrom" data-missing-label="Prices apply from" value={custom.tariffEffectiveFrom} onChange={event => edit("tariffEffectiveFrom", event.target.value)} type="date" required />
              <FieldError name="tariffEffectiveFrom" />
            </label>
            <label className={styles.field}>
              <span>Valid until (if shown)</span>
              <input name="tariffEffectiveTo" value={custom.tariffEffectiveTo} onChange={event => edit("tariffEffectiveTo", event.target.value)} type="date" />
              <FieldError name="tariffEffectiveTo" />
            </label>
            <label className={styles.checkbox}>
              <input name="tariffReviewed" type="checkbox" required data-missing-label="Tick that you checked the prices" checked={reviewed} onChange={event => confirm(event.target.checked)} />
              <span>I checked these prices and the currency against this source.</span>
              <FieldError name="tariffReviewed" />
            </label>
            {untickedByEdit && <p className={styles.description} role="status">You changed the price details, so the tick was cleared. Tick it again once they match your source.</p>}
          </div>
        </div>
      )}
    </fieldset>
  );
}
