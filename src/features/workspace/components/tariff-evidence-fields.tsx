import { FieldError } from "./field-feedback";
export function TariffEvidenceFields() {
  return <fieldset><legend>Confirm your electricity prices</legend>
    <p>Check these prices against your bill before calculating results. This review is saved with your assessment.</p>
    <label>Link to your electricity bill or price schedule<input name="tariffSourceUrl" type="url" required /><FieldError name="tariffSourceUrl" /></label>
    <label>Date you checked the prices<input name="tariffReviewedAt" type="date" required /><FieldError name="tariffReviewedAt" /></label>
    <label>Prices apply from<input name="tariffEffectiveFrom" type="date" required /><FieldError name="tariffEffectiveFrom" /></label>
    <label>Prices valid until<input name="tariffEffectiveTo" type="date" required /><FieldError name="tariffEffectiveTo" /></label>
    <label><input name="tariffReviewed" type="checkbox" required />I checked the prices, currency, and dates against this bill or price schedule.<FieldError name="tariffReviewed" /></label>
  </fieldset>;
}
