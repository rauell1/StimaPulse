import { paymentCurrencies } from "@/lib/billing/input";
export function PaymentFields({ expiry = "" }: { expiry?: string }) {
  return <>
    <label>Payment reference<input name="paymentReference" maxLength={100} placeholder="Provider and transaction reference" /></label>
    <label>Amount received<input name="amount" inputMode="decimal" placeholder="e.g. 5000.00" /></label>
    <label>Currency<select name="currency" defaultValue="KES">{paymentCurrencies.map(currency => <option key={currency}>{currency}</option>)}</select></label>
    <label>Valid through (Nairobi time)<input name="expiresAt" type="date" defaultValue={expiry} /></label>
    <label className="plan-confirm-checkbox"><input type="checkbox" name="paymentConfirmed" /> I have checked that payment was received.</label>
    <p>Paid plans require a payment record and future expiry. These fields are not required when returning an organization to Free.</p>
  </>;
}
