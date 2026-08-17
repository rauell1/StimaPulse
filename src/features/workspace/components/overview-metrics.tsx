import type { PortfolioAggregates } from "../queries";

function formatCurrency(minorUnits: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency,
    maximumFractionDigits: 0,
  }).format(minorUnits / 100);
}

export function OverviewMetrics({ aggregates }: { aggregates: PortfolioAggregates }) {
  return (
    <section className="overview-metrics-grid" aria-label="Portfolio Key Outcomes">
      <article className="metric-card">
        <strong>Lifetime Savings</strong>
        <p>{formatCurrency(aggregates.totalLifetimeSavingsMinor, aggregates.currency)}</p>
      </article>
      <article className="metric-card">
        <strong>Annual Savings (Yr 1)</strong>
        <p>{formatCurrency(aggregates.totalYear1SavingsMinor, aggregates.currency)}</p>
      </article>
      <article className="metric-card">
        <strong>Renewable Fraction</strong>
        <p>{(aggregates.blendedRenewableFrac * 100).toFixed(1)}%</p>
      </article>
      <article className="metric-card">
        <strong>Annual CO2 Avoided</strong>
        <p>{(aggregates.totalCo2AvoidedKgYear / 1000).toFixed(1)} tons</p>
      </article>
    </section>
  );
}
