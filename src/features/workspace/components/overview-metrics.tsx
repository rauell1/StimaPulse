import type { PortfolioAggregates } from "../queries";
import { formatMoneyMinor } from "@/lib/format";

export function OverviewMetrics({ aggregates }: { aggregates: PortfolioAggregates }) {
  return (
    <section className="overview-metrics-grid" aria-label="Portfolio Key Outcomes">
      <article className="metric-card">
        <strong>Lifetime Savings</strong>
        <p>{formatMoneyMinor(aggregates.totalLifetimeSavingsMinor, aggregates.currency, 2)}</p>
      </article>
      <article className="metric-card">
        <strong>Annual Savings (Yr 1)</strong>
        <p>{formatMoneyMinor(aggregates.totalYear1SavingsMinor, aggregates.currency, 2)}</p>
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
