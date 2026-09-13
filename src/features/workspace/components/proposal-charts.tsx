import { projectCashflows, chartScale } from "@/domain/project-cashflows";
import type { HourFlow } from "@/domain/schema";
import type { PreviewInputs } from "@/domain/schema";
import type { FinancialSummary } from "@/domain/schema";

const W = 560;
const H = 196;
const PL = 52; // left pad (y-axis labels)
const PR = 32; // right pad (soc axis labels)
const PT = 12; // top pad
const PB = 36; // bottom pad (x-axis labels)
const CW = W - PL - PR; // 476
const CH = H - PT - PB; // 148

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function fmtMajor(minor: number, exponent: number, compact = false): string {
  const major = minor / 10 ** exponent;
  if (compact) {
    if (Math.abs(major) >= 1_000_000)
      return `${(major / 1_000_000).toFixed(1)}M`;
    if (Math.abs(major) >= 1_000) return `${(major / 1_000).toFixed(0)}K`;
  }
  return major.toLocaleString("en", { maximumFractionDigits: 0 });
}

function DailyEnergyChart({ hours }: { hours: HourFlow[] }) {
  if (hours.length === 0) return null;
  const maxKw = Math.max(
    1,
    ...hours.map((h) => Math.max(h.solarAcKw, h.loadKw + h.evKw)),
  );

  const xH = (hour: number) => round2(PL + (hour / 23) * CW);
  const yKw = (kw: number) => round2(PT + CH - (kw / maxKw) * CH);
  const ySoc = (frac: number) => round2(PT + CH - frac * CH);

  const solarPts = hours
    .map((h) => `${xH(h.hour)},${yKw(h.solarAcKw)}`)
    .join(" ");
  const loadPts = hours
    .map((h) => `${xH(h.hour)},${yKw(h.loadKw + h.evKw)}`)
    .join(" ");
  const socPts = hours.map((h) => `${xH(h.hour)},${ySoc(h.socFrac)}`).join(" ");

  // Area path under solar curve
  const firstX = xH(0);
  const lastX = xH(23);
  const baseY = round2(PT + CH);
  const solarAreaPts = `${firstX},${baseY} ${solarPts} ${lastX},${baseY}`;

  // Y-axis labels
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
    y: round2(PT + CH - f * CH),
    label: `${(f * maxKw).toFixed(1)}`,
  }));

  return (
    <figure className="proposal-chart">
      <figcaption className="proposal-chart-title">
        Daily energy profile
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="24-hour solar generation and site demand profile"
      >
        {/* Grid lines */}
        {yTicks.map((t) => (
          <line
            key={t.label}
            x1={PL}
            y1={t.y}
            x2={W - PR}
            y2={t.y}
            stroke="#e2e6df"
            strokeWidth="1"
          />
        ))}
        {/* Y-axis labels (kW) */}
        {yTicks.map((t) => (
          <text
            key={t.label}
            x={PL - 6}
            y={t.y + 4}
            textAnchor="end"
            fontSize="9"
            fill="#6d7f6a"
          >
            {t.label} kW
          </text>
        ))}
        {/* Y-axis labels (SOC %) */}
        {yTicks.map((t, i) => (
          <text
            key={`soc-${i}`}
            x={W - PR + 6}
            y={t.y + 4}
            textAnchor="start"
            fontSize="9"
            fill="#275d4a"
          >
            {i * 25}%
          </text>
        ))}
        {/* Solar area fill */}
        <polygon points={solarAreaPts} fill="#d9f95f" fillOpacity="0.3" />
        {/* Solar line */}
        <polyline
          points={solarPts}
          fill="none"
          stroke="#a8bf2a"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {/* Demand line */}
        <polyline
          points={loadPts}
          fill="none"
          stroke="#1a2218"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {/* Battery SOC line (dashed) */}
        <polyline
          points={socPts}
          fill="none"
          stroke="#275d4a"
          strokeWidth="1.5"
          strokeDasharray="4 3"
          strokeLinejoin="round"
        />
        {/* X axis */}
        <line
          x1={PL}
          y1={PT + CH}
          x2={W - PR}
          y2={PT + CH}
          stroke="#cfd5cc"
          strokeWidth="1"
        />
        {/* X-axis hour labels */}
        {[0, 6, 12, 18, 23].map((h) => (
          <text
            key={h}
            x={xH(h)}
            y={H - 8}
            textAnchor="middle"
            fontSize="10"
            fill="#6d7f6a"
          >
            {h}:00
          </text>
        ))}
      </svg>
      <div className="proposal-chart-legend">
        <span className="pcl-solar">Solar generation</span>
        <span className="pcl-demand">Site demand</span>
        <span className="pcl-soc">Battery SOC</span>
      </div>
    </figure>
  );
}

function CashflowChart({
  financial,
  financialInputs,
  pvDegradation,
  currency,
  exponent,
  cumulative = false,
}: {
  financial: FinancialSummary;
  financialInputs: PreviewInputs["financial"];
  pvDegradation: number;
  currency: string;
  exponent: number;
  cumulative?: boolean;
}) {
  const ledger = projectCashflows(
    financial.savingsDayMinor,
    financialInputs,
    pvDegradation,
  );
  const rows = cumulative ? ledger : ledger.slice(1);
  const values = rows.map((r) => (cumulative ? r.cumulativeMinor : r.netMinor));
  const scale = chartScale(values, CH);
  const y = (v: number) => round2(PT + scale.y(v));
  const step = CW / Math.max(1, rows.length);
  const x = (i: number) => round2(PL + step * (i + 0.5));
  const title = cumulative
    ? "Cumulative cash flow after initial investment"
    : "Annual cash flow after operating costs and replacements";
  return (
    <figure className="proposal-chart">
      <figcaption className="proposal-chart-title">
        {title} ({currency})
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}, full ${financialInputs.analysisYears}-year term`}
      >
        {[...new Set([scale.min, 0, scale.max])].map((v) => (
          <g key={v}>
            <line
              x1={PL}
              x2={W - PR}
              y1={y(v)}
              y2={y(v)}
              stroke={v === 0 ? "#526d5b" : "#e2e6df"}
            />
            <text
              x={PL - 6}
              y={y(v) + 4}
              fontSize="9"
              textAnchor="end"
              fill="#43523f"
            >
              {fmtMajor(v, exponent, true)}
            </text>
          </g>
        ))}
        {cumulative ? (
          <polyline
            points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
            fill="none"
            stroke="#275d4a"
            strokeWidth="2.5"
          />
        ) : (
          values.map((v, i) => (
            <rect
              key={i}
              x={x(i) - step * 0.35}
              y={Math.min(y(v), y(0))}
              width={step * 0.7}
              height={Math.abs(y(v) - y(0))}
              fill={v < 0 ? "#a83535" : "#275d4a"}
            >
              <title>{`Year ${rows[i].year}: ${fmtMajor(v, exponent)} ${currency}`}</title>
            </rect>
          ))
        )}
        {rows.map((r, i) =>
          r.year === 0 ||
          r.year === 1 ||
          r.year % 5 === 0 ||
          i === rows.length - 1 ? (
            <text
              key={r.year}
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
              fontSize="9"
              fill="#43523f"
            >
              {r.year}
            </text>
          ) : null,
        )}
      </svg>
      <p className="report-note">
        Years are shown on the horizontal axis. Negative years remain visible.{" "}
        {cumulative
          ? "Includes the initial investment at year zero. First cost recovery can be followed by later replacement outflows."
          : "Gross savings less recurring operating costs and scheduled replacements."}
      </p>
    </figure>
  );
}
const AnnualSavingsChart = CashflowChart;
function PaybackCurveChart(props: Parameters<typeof CashflowChart>[0]) {
  return <CashflowChart {...props} cumulative />;
}

interface ProposalChartsProps {
  hours: HourFlow[];
  financial: FinancialSummary;
  financialInputs: PreviewInputs["financial"];
  pvDegradationFracPerYear: number;
  currency: string;
  minorUnitExponent: number;
}

export function ProposalCharts({
  hours,
  financial,
  financialInputs,
  pvDegradationFracPerYear,
  currency,
  minorUnitExponent,
}: ProposalChartsProps) {
  const hasFinancial =
    financial.baselineCostDayMinor > 0 && financialInputs.capexMinor > 0;
  return (
    <>
      <DailyEnergyChart hours={hours} />
      {hasFinancial && (
        <>
          <AnnualSavingsChart
            financial={financial}
            financialInputs={financialInputs}
            pvDegradation={pvDegradationFracPerYear}
            currency={currency}
            exponent={minorUnitExponent}
          />
          <PaybackCurveChart
            financial={financial}
            financialInputs={financialInputs}
            pvDegradation={pvDegradationFracPerYear}
            currency={currency}
            exponent={minorUnitExponent}
          />
        </>
      )}
    </>
  );
}
