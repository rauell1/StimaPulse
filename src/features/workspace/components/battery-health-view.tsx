"use client";

import { useMemo, useState } from "react";
import type { PreviewInputs, PreviewResult } from "@/domain/schema";
import {
  evaluateBatteryHealth,
  BATTERY_CHEMISTRIES,
  type BatteryChemistry,
} from "@/domain/battery-health";
import { formatMoneyMinor } from "@/lib/format";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import styles from "./battery-health-view.module.css";

interface BatteryHealthViewProps {
  inputs: PreviewInputs;
  outputs: PreviewResult;
}

export function BatteryHealthView({ inputs, outputs }: BatteryHealthViewProps) {
  const usableKwh = inputs.battery.usableKwh;
  const currency = inputs.site.currency;
  const market = SUPPORTED_MARKETS.find((m) => m.currency === currency);
  const exponent = market?.minorUnitExponent ?? 2;

  // Initialize ambient temperature from monthly averages if available
  const initialTemp = useMemo(() => {
    const monthly = inputs.solarResource.monthlyAmbientTempC;
    if (monthly && monthly.length === 12) {
      const avg = monthly.reduce((sum, v) => sum + v, 0) / 12;
      return Math.round(avg);
    }
    return 28; // Default East African ambient baseline
  }, [inputs.solarResource.monthlyAmbientTempC]);

  const [ambientTempC, setAmbientTempC] = useState<number>(initialTemp);
  const [chemistry, setChemistry] = useState<BatteryChemistry>("LFP");
  const [dodLimit, setDodLimit] = useState<number>(90);
  const [cRateFactor, setCRateFactor] = useState<number>(1.0);

  // Extract hourly SOC trajectory from dispatch results
  const baseSocByHour = useMemo(() => {
    return outputs.hours.map((h) => h.socFrac);
  }, [outputs.hours]);

  // Scaled SOC profile based on interactive DoD slider
  const effectiveSocByHour = useMemo(() => {
    const minSoc = Math.min(...baseSocByHour);
    const maxSoc = Math.max(...baseSocByHour);
    const rawDoD = maxSoc - minSoc;
    if (rawDoD <= 0.01) return baseSocByHour;

    const targetMaxDoD = dodLimit / 100;
    const scale = Math.min(1.0, targetMaxDoD / rawDoD);

    return baseSocByHour.map((soc) => {
      // Re-center around midpoint with scale
      const mid = (maxSoc + minSoc) / 2;
      return Math.max(0.05, Math.min(1.0, mid + (soc - mid) * scale));
    });
  }, [baseSocByHour, dodLimit]);

  // Evaluate battery health deterministically
  const health = useMemo(() => {
    const maxChargeKw = inputs.battery.maxChargeKw * cRateFactor;
    const maxDischargeKw = inputs.battery.maxDischargeKw * cRateFactor;

    return evaluateBatteryHealth({
      usableKwh,
      maxChargeKw,
      maxDischargeKw,
      socByHour: effectiveSocByHour,
      ambientTempC,
      chemistry,
      capexMinor: inputs.financial.capexMinor,
      replacementCostMinor: inputs.financial.replacements.find((r) => r.costMinor > 0)?.costMinor,
      eolRetentionFraction: 0.80,
      projectionYears: 15,
    });
  }, [usableKwh, inputs.battery.maxChargeKw, inputs.battery.maxDischargeKw, cRateFactor, effectiveSocByHour, ambientTempC, chemistry, inputs.financial.capexMinor, inputs.financial.replacements]);

  if (usableKwh <= 0) {
    return null;
  }

  // Visual Score Styling
  const scoreColor =
    health.healthScore >= 85
      ? "#10b981"
      : health.healthScore >= 70
        ? "#0d9488"
        : health.healthScore >= 50
          ? "#f59e0b"
          : "#ef4444";

  // Chart Geometry (viewBox: 680 x 240)
  const W = 680;
  const H = 240;
  const PAD_L = 50;
  const PAD_R = 30;
  const PAD_T = 25;
  const PAD_B = 35;
  const PLOT_W = W - PAD_L - PAD_R; // 600
  const PLOT_H = H - PAD_T - PAD_B; // 180

  // Y-axis: 50% to 100% capacity retention
  const MIN_Y = 0.50;
  const MAX_Y = 1.00;
  const scaleX = (year: number) => PAD_L + (year / 15) * PLOT_W;
  const scaleY = (retention: number) => {
    const clamped = Math.max(MIN_Y, Math.min(MAX_Y, retention));
    return PAD_T + (1 - (clamped - MIN_Y) / (MAX_Y - MIN_Y)) * PLOT_H;
  };

  const eolY = scaleY(0.80);

  // Total Retention Points
  const retentionPolyPoints = health.degradationCurve
    .map((pt) => `${scaleX(pt.year).toFixed(1)},${scaleY(pt.retentionFrac).toFixed(1)}`)
    .join(" ");

  // Shaded Area Points under curve down to baseline (MIN_Y)
  const baseY = scaleY(MIN_Y);
  const areaPoints = `${scaleX(0)},${baseY} ${retentionPolyPoints} ${scaleX(15)},${baseY}`;

  // Calendar Retention Line (1.0 - calendar loss)
  const calPolyPoints = health.degradationCurve
    .map((pt) => `${scaleX(pt.year).toFixed(1)},${scaleY(Math.max(0.5, 1.0 - pt.calendarLossFrac)).toFixed(1)}`)
    .join(" ");

  // Y-Axis Ticks: 50%, 60%, 70%, 80%, 90%, 100%
  const yTicks = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0];

  return (
    <section className={styles.container} aria-label="Battery Health & Degradation Analysis">
      <div className={styles.header}>
        <div className={styles.titleArea}>
          <h3>Battery Health &amp; Degradation Lifecycle</h3>
          <p>
            Electrochemical aging assessment using ASTM E1049-85 Rainflow cycle counting,
            Arrhenius thermal acceleration, and calendar vs. cycling separation.
          </p>
        </div>
        <div className={styles.scoreBadge}>
          <div className={styles.scoreCircle} style={{ background: scoreColor }}>
            {health.healthScore}
          </div>
          <div className={styles.scoreMeta}>
            <span className={styles.scoreLabel}>Health Index</span>
            <span className={styles.scoreGrade} style={{ color: scoreColor }}>
              {health.healthGrade}
            </span>
          </div>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Remaining Useful Life</span>
          <span className={styles.kpiValue}>
            {health.remainingUsefulLifeYears > 15 ? ">15 yrs" : `${health.remainingUsefulLifeYears.toFixed(1)} yrs`}
          </span>
          <span className={styles.kpiSub}>To 80% EoL retention</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Recommended Overhaul</span>
          <span className={styles.kpiValue}>
            {health.recommendedReplacementYear ? `Year ${health.recommendedReplacementYear}` : "> Year 15"}
          </span>
          <span className={styles.kpiSub}>Replacement scheduling</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Year 10 Retention</span>
          <span className={styles.kpiValue}>{(health.retentionAtYear10 * 100).toFixed(1)}%</span>
          <span className={styles.kpiSub}>
            {((1 - health.retentionAtYear10) * 100).toFixed(1)}% cumulative fade
          </span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Annual Cycling Intensity</span>
          <span className={styles.kpiValue}>{health.efcPerYear} EFC/yr</span>
          <span className={styles.kpiSub}>{health.efcPerDay.toFixed(2)} full cycles/day</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Thermal Factor</span>
          <span className={styles.kpiValue}>{health.thermalAccelerationFactor.toFixed(2)}x</span>
          <span className={styles.kpiSub}>{health.effectiveCellTempC.toFixed(0)}°C effective cell temp</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Levelized Throughput Cost</span>
          <span className={styles.kpiValue}>
            {health.lcosThroughputMinor !== null
              ? formatMoneyMinor(health.lcosThroughputMinor, currency, exponent, market?.countryCode)
              : "N/A"}
          </span>
          <span className={styles.kpiSub}>Per kWh discharged over life</span>
        </div>
      </div>

      <div className={styles.chartCard}>
        <div className={styles.chartHeader}>
          <h4 className={styles.chartTitle}>15-Year Capacity Retention Trajectory</h4>
          <div className={styles.legend}>
            <span className={styles.legendItem}>
              <span className={styles.legendColor} style={{ background: "#10b981" }} />
              Combined Retention
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendColor} style={{ background: "#3b82f6" }} />
              Calendar Baseline
            </span>
            <span className={styles.legendItem}>
              <span
                className={styles.legendColor}
                style={{
                  background: "transparent",
                  borderTop: "2px dashed #ef4444",
                  height: "0",
                  width: "14px",
                }}
              />
              80% Warranty EoL
            </span>
          </div>
        </div>

        <div className={styles.svgWrapper}>
          <svg className={styles.chartSvg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="15-year battery capacity retention curve showing degradation from 100% down to 80% EoL threshold">
            <defs>
              <linearGradient id="retentionGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Grid & Y-Ticks */}
            {yTicks.map((val) => {
              const y = scaleY(val);
              return (
                <g key={val}>
                  <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="#e2eae6" strokeWidth="1" strokeDasharray={val === 0.8 ? "4,4" : undefined} />
                  <text x={PAD_L - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#657870">
                    {(val * 100).toFixed(0)}%
                  </text>
                </g>
              );
            })}

            {/* X-Axis Ticks (Years 0, 3, 6, 9, 12, 15) */}
            {[0, 3, 6, 9, 12, 15].map((yr) => {
              const x = scaleX(yr);
              return (
                <g key={yr}>
                  <line x1={x} y1={PAD_T} x2={x} y2={H - PAD_B} stroke="#f0f4f2" strokeWidth="1" />
                  <text x={x} y={H - PAD_B + 18} textAnchor="middle" fontSize="11" fill="#657870">
                    Yr {yr}
                  </text>
                </g>
              );
            })}

            {/* 80% EoL Threshold Line */}
            <line x1={PAD_L} y1={eolY} x2={W - PAD_R} y2={eolY} stroke="#ef4444" strokeWidth="1.5" strokeDasharray="5,4" />
            <text x={W - PAD_R - 4} y={eolY - 6} textAnchor="end" fontSize="10" fill="#dc2626" fontWeight="bold">
              80% End-of-Life Limit
            </text>

            {/* Shaded area */}
            <polygon points={areaPoints} fill="url(#retentionGrad)" />

            {/* Calendar Loss Line */}
            <polyline fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" points={calPolyPoints} opacity="0.8" />

            {/* Combined Retention Polyline */}
            <polyline fill="none" stroke="#10b981" strokeWidth="2.5" points={retentionPolyPoints} />

            {/* Data Dots on Years */}
            {health.degradationCurve.map((pt) => {
              if (pt.year % 3 !== 0 && pt.year !== 15 && pt.year !== health.recommendedReplacementYear) return null;
              const cx = scaleX(pt.year);
              const cy = scaleY(pt.retentionFrac);
              const isReplacement = pt.year === health.recommendedReplacementYear;
              return (
                <g key={pt.year}>
                  <circle cx={cx} cy={cy} r={isReplacement ? 5 : 3.5} fill={isReplacement ? "#ef4444" : "#10b981"} stroke="#ffffff" strokeWidth="1.5">
                    <title>{`Year ${pt.year}: ${(pt.retentionFrac * 100).toFixed(1)}% (${pt.remainingKwh.toFixed(1)} kWh remaining)`}</title>
                  </circle>
                  {isReplacement && (
                    <text x={cx} y={cy - 10} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#dc2626">
                      Overhaul Year {pt.year}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Interactive Sensitivity & Operating Conditions Controls */}
      <div className={styles.controlsGrid}>
        <div className={styles.controlGroup}>
          <label className={styles.controlLabel} htmlFor="ambient-temp-slider">
            <span>Ambient Operating Temp</span>
            <span className={styles.controlVal}>{ambientTempC}°C</span>
          </label>
          <input
            id="ambient-temp-slider"
            type="range"
            min="15"
            max="45"
            step="1"
            value={ambientTempC}
            onChange={(e) => setAmbientTempC(Number(e.target.value))}
            className={styles.slider}
          />
          <p className={styles.controlHint}>
            {ambientTempC <= 25
              ? "Conditioned battery room (25°C ideal)"
              : ambientTempC <= 35
                ? "Standard ventilated enclosure"
                : "Unshaded hot African desert / ASAL site"}
          </p>
        </div>

        <div className={styles.controlGroup}>
          <label className={styles.controlLabel} htmlFor="battery-chem-select">
            <span>Battery Chemistry</span>
          </label>
          <select
            id="battery-chem-select"
            value={chemistry}
            onChange={(e) => setChemistry(e.target.value as BatteryChemistry)}
            className={styles.select}
          >
            {Object.entries(BATTERY_CHEMISTRIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.name}
              </option>
            ))}
          </select>
          <p className={styles.controlHint}>
            {chemistry === "LFP"
              ? "LiFePO4: 6,000 cycles, safe & thermal resilient"
              : chemistry === "NMC"
                ? "NMC: High density, higher thermal sensitivity"
                : "Deep Cycle Lead: 1,200 cycles, heavy temp penalty"}
          </p>
        </div>

        <div className={styles.controlGroup}>
          <label className={styles.controlLabel} htmlFor="dod-limit-slider">
            <span>Cycling Depth Limit (DoD)</span>
            <span className={styles.controlVal}>{dodLimit}%</span>
          </label>
          <input
            id="dod-limit-slider"
            type="range"
            min="50"
            max="100"
            step="5"
            value={dodLimit}
            onChange={(e) => setDodLimit(Number(e.target.value))}
            className={styles.slider}
          />
          <p className={styles.controlHint}>
            Reserving 10-20% capacity shields cells from mechanical stress and deep cycle fatigue.
          </p>
        </div>

        <div className={styles.controlGroup}>
          <label className={styles.controlLabel} htmlFor="crate-slider">
            <span>Discharge C-Rate Limit</span>
            <span className={styles.controlVal}>{(0.5 * cRateFactor).toFixed(2)}C</span>
          </label>
          <input
            id="crate-slider"
            type="range"
            min="0.5"
            max="1.5"
            step="0.1"
            value={cRateFactor}
            onChange={(e) => setCRateFactor(Number(e.target.value))}
            className={styles.slider}
          />
          <p className={styles.controlHint}>
            Controls peak inverter discharge power relative to rated battery capacity.
          </p>
        </div>
      </div>

      {/* Warranty & Operational Risk Box */}
      <div
        className={`${styles.warrantyBox} ${
          health.warrantyRiskLevel === "LOW"
            ? styles.warrantyLow
            : health.warrantyRiskLevel === "MODERATE"
              ? styles.warrantyModerate
              : styles.warrantyHigh
        }`}
      >
        <div className={styles.warrantyHeader}>
          <span className={styles.warrantyTitle}>
            Warranty Compliance &amp; Operational Risk Advisory
          </span>
          <span
            className={`${styles.riskBadge} ${
              health.warrantyRiskLevel === "LOW"
                ? styles.riskBadgeLow
                : health.warrantyRiskLevel === "MODERATE"
                  ? styles.riskBadgeMod
                  : styles.riskBadgeHigh
            }`}
          >
            {health.warrantyRiskLevel} RISK
          </span>
        </div>
        {health.warrantyRiskFactors.length > 0 ? (
          <ul className={styles.riskList}>
            {health.warrantyRiskFactors.map((factor) => (
              <li key={factor.code}>
                <strong>{factor.title}:</strong> {factor.description}
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ margin: 0, fontSize: "0.85rem", lineHeight: 1.5 }}>
            Operational profile is well within standard manufacturer guidelines (DoD &le; {(BATTERY_CHEMISTRIES[chemistry].maxRecommendedDoD * 100).toFixed(0)}%, C-rate &le; {BATTERY_CHEMISTRIES[chemistry].maxContinuousCRate}C, and ambient temperature &le; 30°C). Standard 5 to 10-year manufacturer warranties are fully preserved.
          </p>
        )}
      </div>
    </section>
  );
}
