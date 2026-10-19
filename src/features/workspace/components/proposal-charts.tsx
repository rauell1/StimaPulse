import { projectCashflows, chartScale } from "@/domain/project-cashflows";
import type { HourFlow } from "@/domain/schema";
import type { PreviewInputs } from "@/domain/schema";
import type { FinancialSummary } from "@/domain/schema";
import { DEMAND_COLOR, SERIES_COLOR } from "@/domain/chart-palette";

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
            fill="#6d7f6a"
          >
            {i * 25}%
          </text>
        ))}
        {/* Solar area fill */}
        <polygon points={solarAreaPts} fill={SERIES_COLOR.solar} fillOpacity="0.18" />
        {/* Solar line */}
        <polyline
          points={solarPts}
          fill="none"
          stroke={SERIES_COLOR.solar}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {/* Demand line */}
        <polyline
          points={loadPts}
          fill="none"
          stroke={DEMAND_COLOR}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {/* Battery SOC line (dashed) */}
        <polyline
          points={socPts}
          fill="none"
          stroke={SERIES_COLOR.battery}
          strokeWidth="2"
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

  const yTicks = (() => {
    const ticks: number[] = [];
    if (scale.min < 0 && scale.max > 0) {
      ticks.push(scale.min, Math.round(scale.min * 0.5), 0, Math.round(scale.max * 0.5), scale.max);
    } else if (scale.min === 0) {
      [0, 0.25, 0.5, 0.75, 1].forEach((f) => ticks.push(Math.round(scale.max * f)));
    } else {
      [1, 0.75, 0.5, 0.25, 0].forEach((f) => ticks.push(Math.round(scale.min * f)));
    }
    return Array.from(new Set(ticks)).sort((a, b) => a - b);
  })();

  const gradId = cumulative ? "cumCashflowGrad" : "annCashflowGrad";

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
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#275d4a" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#275d4a" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Gridlines and Y-axis labels */}
        {yTicks.map((v) => (
          <g key={v}>
            <line
              x1={PL}
              x2={W - PR}
              y1={y(v)}
              y2={y(v)}
              stroke={v === 0 ? "#435d4d" : "#e6ebe4"}
              strokeWidth={v === 0 ? "1.5" : "1"}
              strokeDasharray={v === 0 ? undefined : "3 3"}
            />
            <text
              x={PL - 8}
              y={y(v) + 3}
              fontSize="9"
              textAnchor="end"
              fill={v === 0 ? "#275d4a" : "#617362"}
              fontWeight={v === 0 ? "600" : "400"}
            >
              {fmtMajor(v, exponent, true)}
            </text>
          </g>
        ))}

        {/* Break-even milestone tag for cumulative curve */}
        {cumulative &&
          financial.simplePaybackYears !== null &&
          financial.simplePaybackYears > 0 &&
          financial.simplePaybackYears <= financialInputs.analysisYears && (
            <g>
              <text
                x={W - PR}
                y={Math.max(PT + 10, y(0) - 6)}
                textAnchor="end"
                fontSize="9"
                fontWeight="600"
                fill="#275d4a"
              >
                Break-even: ~{financial.simplePaybackYears.toFixed(1)} yrs
              </text>
            </g>
          )}

        {/* Chart body */}
        {cumulative ? (
          <>
            {/* Area fill under curve */}
            <polygon
              points={`${x(0)},${y(0)} ${values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} ${x(values.length - 1)},${y(0)}`}
              fill={`url(#${gradId})`}
            />
            <polyline
              points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
              fill="none"
              stroke="#275d4a"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {/* Data points on milestone years */}
            {rows.map((r, i) =>
              r.year === 0 || r.year % 5 === 0 || i === rows.length - 1 ? (
                <circle
                  key={r.year}
                  cx={x(i)}
                  cy={y(values[i])}
                  r="3"
                  fill="#275d4a"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                >
                  <title>{`Year ${r.year}: ${fmtMajor(values[i], exponent)} ${currency}`}</title>
                </circle>
              ) : null,
            )}
          </>
        ) : (
          values.map((v, i) => (
            <rect
              key={i}
              x={x(i) - step * 0.35}
              y={Math.min(y(v), y(0))}
              width={step * 0.7}
              height={Math.max(1, Math.abs(y(v) - y(0)))}
              rx="2"
              fill={v < 0 ? "#c24141" : "#275d4a"}
            >
              <title>{`Year ${rows[i].year}: ${fmtMajor(v, exponent)} ${currency}`}</title>
            </rect>
          ))
        )}

        {/* X-axis baseline */}
        <line
          x1={PL}
          x2={W - PR}
          y1={H - PB}
          y2={H - PB}
          stroke="#cfd5cc"
          strokeWidth="1"
        />

        {/* X-axis labels: avoid 0 and 1 collision */}
        {rows.map((r, i) => {
          const show = cumulative
            ? r.year === 0 || r.year % 5 === 0 || (i === rows.length - 1 && r.year % 5 >= 3)
            : r.year === 1 || r.year % 5 === 0 || (i === rows.length - 1 && r.year % 5 >= 3);
          return show ? (
            <text
              key={r.year}
              x={x(i)}
              y={H - 12}
              textAnchor="middle"
              fontSize="9"
              fill="#526350"
            >
              Yr {r.year}
            </text>
          ) : null;
        })}
      </svg>
      <p className="report-note chart-axis-note">
        Horizontal axis displays project timeline in years.{" "}
        {cumulative
          ? "Reflects initial CAPEX at Year 0 followed by cumulative net operational savings and major equipment overhaul cycles."
          : "Net annual cash benefit after accounting for recurring maintenance costs and scheduled inverter/battery replacements."}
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
