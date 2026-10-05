export function TariffEvidenceFields() {
  return <fieldset><legend>Reviewed tariff evidence</legend>
    <label>Utility schedule or invoice source URL<input name="tariffSourceUrl" type="url" required /></label>
    <label>Reviewed on<input name="tariffReviewedAt" type="date" required /></label>
    <label>Effective from<input name="tariffEffectiveFrom" type="date" required /></label>
    <label>Valid through<input name="tariffEffectiveTo" type="date" required /></label>
    <label><input name="tariffReviewed" type="checkbox" required />I checked this project&apos;s tariff rates, currency and validity against this source.</label>
  </fieldset>;
}
