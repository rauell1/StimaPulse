import { FieldError } from "./field-feedback";
import styles from "./tariff-evidence-fields.module.css";

export function TariffEvidenceFields() {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Confirm your electricity prices</legend>
      <p className={styles.description}>
        Check these prices against your bill before calculating results. This review is saved with your assessment.
      </p>
      <div className={styles.grid}>
        <label className={`${styles.field} ${styles.source}`}>
          <span>Link to your electricity bill or price schedule</span>
          <input name="tariffSourceUrl" type="url" required />
          <FieldError name="tariffSourceUrl" />
        </label>
        <label className={styles.field}>
          <span>Date you checked the prices</span>
          <input name="tariffReviewedAt" type="date" required />
          <FieldError name="tariffReviewedAt" />
        </label>
        <label className={styles.field}>
          <span>Prices apply from</span>
          <input name="tariffEffectiveFrom" type="date" required />
          <FieldError name="tariffEffectiveFrom" />
        </label>
        <label className={styles.field}>
          <span>Prices valid until</span>
          <input name="tariffEffectiveTo" type="date" required />
          <FieldError name="tariffEffectiveTo" />
        </label>
        <label className={styles.checkbox}>
          <input name="tariffReviewed" type="checkbox" required />
          <span>I checked the prices, currency, and dates against this bill or price schedule.</span>
          <FieldError name="tariffReviewed" />
        </label>
      </div>
    </fieldset>
  );
}
