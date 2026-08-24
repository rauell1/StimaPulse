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
    if (Math.abs(major) >= 1_000_000) return `${(major / 1_000_000).toFixed(1)}M`;
    if (Math.abs(major) >= 1_000) return `${(major / 1_000).toFixed(0)}K`;
  }
  return major.toLocaleString("en", { maximumFractionDigits: 0 });
}

function computeYearlyCashflows(
  savingsDayMinor: number,
  fin: PreviewInputs["financial"],
  pvDegradationFracPerYear: number,
): number[] {
  const cashflows: number[] = [-fin.capexMinor];
  for (let y = 1; y <= fin.analysisYears; y++) {
    const escalation = (1 + fin.tariffEscalationFracPerYear) ** (y - 1);
    const degradation = (1 - pvDegradationFracPerYear) ** (y - 1);
    const savingsYear = savingsDayMinor * 365 * escalation * degradation;
    const replacement = fin.replacements
      .filter((r) => r.year === y)
      .reduce((a, r) => a + r.costMinor, 0);
    const om = fin.omPerYearMinor * (1 + fin.omEscalationFracPerYear) ** (y - 1);
    cashflows.push(savingsYear - om - replacement);
  }
  return cashflows;
}

function DailyEnergyChart({ hours }: { hours: HourFlow[] }) {
  if (hours.length === 0) return null;
  const maxKw = Math.max(1, ...hours.map((h) => Math.max(h.solarAcKw, h.loadKw + h.evKw)));

  const xH = (hour: number) => round2(PL + (hour / 23) * CW);
  const yKw = (kw: number) => round2(PT + CH - (kw / maxKw) * CH);
  const ySoc = (frac: number) => round2(PT + CH - frac * CH);

  const solarPts = hours.map((h) => `${xH(h.hour)},${yKw(h.solarAcKw)}`).join(" ");
  const loadPts = hours.map((h) => `${xH(h.hour)},${yKw(h.loadKw + h.evKw)}`).join(" ");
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
      <figcaption className="proposal-chart-title">Daily energy profile</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="24-hour solar generation and site demand profile">
        {/* Grid lines */}
        {yTicks.map((t) => (
          <line key={t.label} x1={PL} y1={t.y} x2={W - PR} y2={t.y} stroke="#e2e6df" strokeWidth="1" />
        ))}
        {/* Y-axis labels (kW) */}
        {yTicks.map((t) => (
          <text key={t.label} x={PL - 6} y={t.y + 4} textAnchor="end" fontSize="9" fill="#6d7f6a">{t.label} kW</text>
        ))}
        {/* Y-axis labels (SOC %) */}
        {yTicks.map((t, i) => (
          <text key={`soc-${i}`} x={W - PR + 6} y={t.y + 4} textAnchor="start" fontSize="9" fill="#275d4a">{i * 25}%</text>
        ))}
        {/* Solar area fill */}
        <polygon points={solarAreaPts} fill="#d9f95f" fillOpacity="0.3" />
        {/* Solar line */}
        <polyline points={solarPts} fill="none" stroke="#a8bf2a" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {/* Demand line */}
        <polyline points={loadPts} fill="none" stroke="#1a2218" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {/* Battery SOC line (dashed) */}
        <polyline points={socPts} fill="none" stroke="#275d4a" strokeWidth="1.5" strokeDasharray="4 3" strokeLinejoin="round" />
        {/* X axis */}
        <line x1={PL} y1={PT + CH} x2={W - PR} y2={PT + CH} stroke="#cfd5cc" strokeWidth="1" />
        {/* X-axis hour labels */}
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} x={xH(h)} y={H - 8} textAnchor="middle" fontSize="10" fill="#6d7f6a">{h}:00</text>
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

function AnnualSavingsChart({
  financial,
  financialInputs,
  pvDegradation,
  currency,
  exponent,
}: {
  financial: FinancialSummary;
  financialInputs: PreviewInputs["financial"];
  pvDegradation: number;
  currency: string;
  exponent: number;
}) {
  const cashflows = computeYearlyCashflows(financial.savingsDayMinor, financialInputs, pvDegradation);
  const annualCashflows = cashflows.slice(1); // drop year-0 capex
  const years = Math.min(annualCashflows.length, 15);
  const maxSavings = Math.max(1, ...annualCashflows.slice(0, years));
  const barW = Math.floor((CW / years) * 0.72);
  const gap = Math.floor((CW / years) * 0.28);

  // Find simple payback year
  let cumulative = -financialInputs.capexMinor;
  let paybackYear: number | null = null;
  for (let i = 0; i < annualCashflows.length; i++) {
    cumulative += annualCashflows[i];
    if (cumulative >= 0 && paybackYear === null) {
      paybackYear = i + 1;
    }
  }

  const xBar = (i: number) => round2(PL + i * (barW + gap) + gap / 2);
  const yBar = (val: number) => round2(PT + CH - Math.max(0, val / maxSavings) * CH);
  const barH = (val: number) => round2(Math.max(0, val / maxSavings) * CH);
  const baseY = round2(PT + CH);

  const paybackX = paybackYear !== null ? xBar(paybackYear - 1) + barW / 2 : null;

  return (
    <figure className="proposal-chart">
      <figcaption className="proposal-chart-title">Annual net savings over time ({currency})</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Annual net savings chart over ${years} years`}>
        {/* Grid lines */}
        {[0, 0.5, 1].map((f) => {
          const y = round2(PT + CH - f * CH);
          return <line key={f} x1={PL} y1={y} x2={W - PR} y2={y} stroke="#e2e6df" strokeWidth="1" />;
        })}
        {/* Y-axis labels */}
        {[0, 0.5, 1].map((f) => {
          const y = round2(PT + CH - f * CH);
          const minor = f * maxSavings;
          return (
            <text key={f} x={PL - 6} y={y + 4} textAnchor="end" fontSize="9" fill="#6d7f6a">
              {fmtMajor(minor, exponent, true)}
            </text>
          );
        })}
        {/* Bars */}
        {annualCashflows.slice(0, years).map((cf, i) => (
          <rect
            key={i}
            x={xBar(i)}
            y={yBar(cf)}
            width={barW}
            height={barH(cf)}
            fill={cf >= 0 ? "#2d7a4f" : "#e04f4f"}
            fillOpacity="0.85"
            rx="2"
          />
        ))}
        {/* Payback marker */}
        {paybackX !== null && (
          <>
            <line x1={paybackX} y1={PT} x2={paybackX} y2={baseY} stroke="#a8bf2a" strokeWidth="1.5" strokeDasharray="4 3" />
            <text x={paybackX + 4} y={PT + 12} fontSize="9" fill="#6d8a2a" fontWeight="700">Payback yr {paybackYear}</text>
          </>
        )}
        {/* X axis */}
        <line x1={PL} y1={baseY} x2={W - PR} y2={baseY} stroke="#cfd5cc" strokeWidth="1" />
        {/* X-axis year labels (every 5 years + year 1) */}
        {Array.from({ length: years }, (_, i) => i + 1)
          .filter((y) => y === 1 || y % 5 === 0)
          .map((y) => (
            <text key={y} x={xBar(y - 1) + barW / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#6d7f6a">
              Yr {y}
            </text>
          ))}
      </svg>
      <div className="proposal-chart-legend">
        <span className="pcl-savings">Annual net saving</span>
        {paybackYear !== null && <span className="pcl-payback">Simple payback year {paybackYear}</span>}
      </div>
    </figure>
  );
}

function PaybackCurveChart({
  financial,
  financialInputs,
  pvDegradation,
  currency,
  exponent,
}: {
  financial: FinancialSummary;
  financialInputs: PreviewInputs["financial"];
  pvDegradation: number;
  currency: string;
  exponent: number;
}) {
  const cashflows = computeYearlyCashflows(financial.savingsDayMinor, financialInputs, pvDegradation);
  const years = Math.min(cashflows.length, 16); // year 0 to 15
  const cumulative: number[] = [];
  let sum = 0;
  for (let i = 0; i < years; i++) {
    sum += cashflows[i];
    cumulative.push(sum);
  }

  const minVal = Math.min(...cumulative);
  const maxVal = Math.max(...cumulative);
  const span = Math.max(1, maxVal - minVal);

  const xY = (i: number) => round2(PL + (i / (years - 1)) * CW);
  const yVal = (val: number) => round2(PT + CH - ((val - minVal) / span) * CH);
  const zeroY = yVal(0);

  // Build two polyline segments: below zero (red) and above zero (green)
  const pts: Array<{ x: number; y: number; val: number }> = cumulative.map((v, i) => ({
    x: xY(i),
    y: yVal(v),
    val: v,
  }));

  const ptsStr = pts.map((p) => `${p.x},${p.y}`).join(" ");

  // Y-axis ticks
  const yTicks = [minVal, 0, maxVal].filter((v, i, arr) => arr.indexOf(v) === i && isFinite(v));

  return (
    <figure className="proposal-chart">
      <figcaption className="proposal-chart-title">Cumulative investment return ({currency})</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cumulative investment return over project lifetime">
        {/* Grid lines */}
        {yTicks.map((v) => {
          const y = yVal(v);
          return <line key={v} x1={PL} y1={y} x2={W - PR} y2={y} stroke={v === 0 ? "#b0d060" : "#e2e6df"} strokeWidth={v === 0 ? "1.5" : "1"} />;
        })}
        {/* Y-axis labels */}
        {yTicks.map((v) => (
          <text key={v} x={PL - 6} y={yVal(v) + 4} textAnchor="end" fontSize="9" fill={v === 0 ? "#4a7a20" : "#6d7f6a"}>
            {v === 0 ? "0" : fmtMajor(v, exponent, true)}
          </text>
        ))}
        {/* Area below zero (loss zone) */}
        {minVal < 0 && (
          <rect x={PL} y={zeroY} width={CW} height={Math.min(CH, yVal(minVal) - zeroY)} fill="#fde8e8" fillOpacity="0.4" />
        )}
        {/* Cumulative line */}
        <polyline points={ptsStr} fill="none" stroke="#2d7a4f" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {/* Mark the payback crossover point */}
        {pts.map((p, i) => {
          if (i === 0 || p.val < 0) return null;
          if (i > 0 && cumulative[i - 1] < 0) {
            return (
              <circle key="crossover" cx={p.x} cy={zeroY} r="5" fill="#a8bf2a" stroke="#fff" strokeWidth="2" />
            );
          }
          return null;
        })}
        {/* X axis */}
        <line x1={PL} y1={PT + CH} x2={W - PR} y2={PT + CH} stroke="#cfd5cc" strokeWidth="1" />
        {/* X-axis labels */}
        {Array.from({ length: years }, (_, i) => i)
          .filter((y) => y === 0 || y % 5 === 0 || y === years - 1)
          .map((y) => (
            <text key={y} x={xY(y)} y={H - 8} textAnchor="middle" fontSize="10" fill="#6d7f6a">
              {y === 0 ? "Now" : `Yr ${y}`}
            </text>
          ))}
      </svg>
      <div className="proposal-chart-legend">
        <span className="pcl-savings">Cumulative return</span>
        <span className="pcl-payback">Breakeven point</span>
      </div>
    </figure>
  );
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
  const hasFinancial = financial.baselineCostDayMinor > 0 && financialInputs.capexMinor > 0;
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
