import { allInRateBreakdown, type TariffSurcharges } from "@/domain/tariffs";
import { loanCoverage, COMFORTABLE_DSCR } from "@/domain/project-finance";
import { Kpi } from "./kpi";

/**
 * What one billed kWh is made of on the chosen KPLC schedule: the energy
 * charge, the monthly pass-through charges, the levies and VAT.
 */
export function TariffBreakdown({ baseRateMinor, surcharges, label }: { baseRateMinor: number; surcharges: TariffSurcharges; label: string }) {
  const lines = allInRateBreakdown(baseRateMinor, surcharges);
  const total = lines.reduce((sum, line) => sum + line.perKwhMajor, 0);
  return (
    <details className="studio-details">
      <summary>What makes up the {label} price of KES {total.toFixed(2)} per kWh</summary>
      <div className="studio-details-body">
        <table className="studio-rate-table">
          <tbody>
            {lines.map(line => (
              <tr key={line.id}>
                <th scope="row">{line.label}</th>
                <td>KES {line.perKwhMajor.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Billed price per kWh</th>
              <td>KES {total.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
        <p className="studio-note">The fuel, forex and inflation charges change every month. Compare them with the latest bill.</p>
      </div>
    </details>
  );
}

const LOAN_HEADLINE = {
  comfortable: "The savings repay the loan comfortably",
  tight: "The savings only just repay the loan",
  short: "The savings do not cover the loan repayments",
} as const;

/** Whether the first-year savings, less maintenance, repay a loan for part of the system. */
export function LoanCheck({ capexMinor, savingsMinor, omMinor, debtPct, ratePct, years, money }: {
  capexMinor: number;
  savingsMinor: number;
  omMinor: number;
  debtPct: number;
  ratePct: number;
  years: number;
  money: (minor: number) => string;
}) {
  const cover = loanCoverage({
    capexMinor,
    debtFrac: debtPct / 100,
    annualInterestFrac: ratePct / 100,
    tenorYears: years,
    annualSavingsMinor: savingsMinor,
    annualOperatingCostMinor: omMinor,
  });
  if (!cover) return null;
  return (
    <section className="studio-verdict" data-tone={cover.tone === "comfortable" ? "good" : cover.tone === "tight" ? "fair" : "poor"} aria-labelledby="studio-loan-title">
      <p className="studio-eyebrow">Paying with a loan</p>
      <h3 id="studio-loan-title">{LOAN_HEADLINE[cover.tone]}</h3>
      <div className="studio-kpis">
        <Kpi label={`Borrowed (${debtPct}%)`} value={money(cover.principalMinor)} />
        <Kpi label="Repayment per year" value={money(cover.annualRepaymentMinor)} />
        <Kpi label="Savings cover the repayment" value={`${cover.minimumDscr.toFixed(2)} times`} tone={cover.tone === "comfortable" ? "good" : cover.tone === "tight" ? "warn" : "bad"} />
      </div>
      <p>
        {ratePct}% a year over {years} years. Lenders usually look for savings, after maintenance, of at least {COMFORTABLE_DSCR} times the repayment. Savings are held at the first year&apos;s level, so a rising electricity price only improves this.
      </p>
    </section>
  );
}
