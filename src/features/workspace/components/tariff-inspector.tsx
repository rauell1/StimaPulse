"use client";

import { useMemo, useState } from "react";
import {
  APPROVED_REGIONAL_TARIFFS,
  type ReviewedTariffProfile,
  computeAllInRate,
  KPLC_STANDARD_SURCHARGES,
} from "@/domain/tariffs";
import styles from "./tariff-inspector.module.css";

export interface TariffInspectorProps {
  profiles?: readonly ReviewedTariffProfile[];
  updatedAt?: string | null;
  surchargesEffectiveFrom?: string;
  sourceUnavailable?: boolean;
  countryCode: string;
  currency: string;
  offPeakPriceMajor: number;
  peakPriceMajor: number;
  demandChargePerKwMajor: number | null;
  peakStartHour: number;
  peakEndHour: number;
  onApplyTariff: (tariff: {
    offPeakPriceMajor: number;
    peakPriceMajor: number;
    demandChargePerKwMajor: number | null;
    peakStartHour: number;
    peakEndHour: number;
    slug?: string;
  }) => void;
}

export function TariffInspector({
  profiles = APPROVED_REGIONAL_TARIFFS,
  updatedAt = null,
  surchargesEffectiveFrom = "2026-08-01",
  sourceUnavailable = false,
  countryCode,
  currency,
  offPeakPriceMajor,
  peakPriceMajor,
  demandChargePerKwMajor,
  peakStartHour,
  peakEndHour,
  onApplyTariff,
}: TariffInspectorProps) {
  const [rateMode, setRateMode] = useState<"base" | "all-in">("base");
  const [selectedSlug, setSelectedSlug] = useState<string>("kplc-dc-lifeline");

  const tariffs = useMemo(() => {
    return profiles.filter((t) => t.countryCode === countryCode);
  }, [countryCode, profiles]);

  if (tariffs.length === 0) return null;

  const activeProfile = tariffs.find((t) => t.slug === selectedSlug) ?? tariffs[0];

  const checkMatchesDraft = (t: ReviewedTariffProfile, mode: "base" | "all-in") => {
    const tWin0 = t.structure.energyWindows[0];
    const tWin1 = t.structure.energyWindows.find(
      (w) => w.startHour >= 6 && w.startHour < 22,
    );
    let offMinor = tWin0?.pricePerKwhMinor ?? 0;
    let peakMinor = tWin1 ? tWin1.pricePerKwhMinor : 0;
    if (mode === "all-in") {
      offMinor = computeAllInRate(offMinor, t.structure.surcharges);
      if (peakMinor > 0) {
        peakMinor = computeAllInRate(peakMinor, t.structure.surcharges);
      }
    }
    const targetDemand =
      t.structure.demandChargeMinorPerKwMonth > 0
        ? t.structure.demandChargeMinorPerKwMonth / 100
        : null;
    const matchOff = Math.abs(offPeakPriceMajor - offMinor / 100) < 0.05;
    const matchPeak =
      Math.abs(peakPriceMajor - (peakMinor > 0 ? peakMinor / 100 : 0)) < 0.05;
    const matchDemand = (demandChargePerKwMajor ?? null) === targetDemand;
    const matchHours =
      !tWin1 ||
      (peakStartHour === tWin1.startHour && peakEndHour === tWin1.endHour);
    return matchOff && matchPeak && matchDemand && matchHours;
  };

  const handleSelectTariff = (profile: ReviewedTariffProfile, mode: "base" | "all-in" = rateMode) => {
    setSelectedSlug(profile.slug);

    const win0 = profile.structure.energyWindows[0];
    const win1 = profile.structure.energyWindows.find(
      (w) => w.startHour >= 6 && w.startHour < 22,
    );

    let offPeakMinor = win0 ? win0.pricePerKwhMinor : 800;
    let peakMinor = win1 ? win1.pricePerKwhMinor : 0;

    if (mode === "all-in") {
      offPeakMinor = computeAllInRate(offPeakMinor, profile.structure.surcharges ?? KPLC_STANDARD_SURCHARGES);
      if (peakMinor > 0) {
        peakMinor = computeAllInRate(peakMinor, profile.structure.surcharges ?? KPLC_STANDARD_SURCHARGES);
      }
    }

    const offPeakMajor = offPeakMinor / 100;
    const peakMajor = peakMinor > 0 ? peakMinor / 100 : 0;
    const demandMajor =
      profile.structure.demandChargeMinorPerKwMonth > 0
        ? profile.structure.demandChargeMinorPerKwMonth / 100
        : null;

    onApplyTariff({
      offPeakPriceMajor: offPeakMajor,
      peakPriceMajor: peakMajor,
      demandChargePerKwMajor: demandMajor,
      peakStartHour: win1 ? win1.startHour : 6,
      peakEndHour: win1 ? win1.endHour : 22,
      slug: profile.slug,
    });
  };

  const handleToggleMode = (newMode: "base" | "all-in") => {
    setRateMode(newMode);
    if (activeProfile) {
      handleSelectTariff(activeProfile, newMode);
    }
  };

  const isTou = activeProfile.structure.energyWindows.length > 1;
  const win0 = activeProfile.structure.energyWindows[0];
  const win1 = activeProfile.structure.energyWindows.find(
    (w) => w.startHour >= 6 && w.startHour < 22,
  );

  const baseOffPeak = (win0?.pricePerKwhMinor ?? 800) / 100;
  const basePeak = (win1?.pricePerKwhMinor ?? (win0?.pricePerKwhMinor ?? 800)) / 100;

  const allInOffPeak = computeAllInRate(win0?.pricePerKwhMinor ?? 800, activeProfile.structure.surcharges) / 100;
  const allInPeak = win1
    ? computeAllInRate(win1.pricePerKwhMinor, activeProfile.structure.surcharges) / 100
    : allInOffPeak;

  const displayOffPeak = rateMode === "all-in" ? allInOffPeak : baseOffPeak;
  const displayPeak = rateMode === "all-in" ? allInPeak : basePeak;
  const demandKva = activeProfile.structure.demandChargeMinorPerKwMonth / 100;
  const surcharges = activeProfile.structure.surcharges ?? KPLC_STANDARD_SURCHARGES;
  const billMonth = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${surchargesEffectiveFrom}T00:00:00Z`));

  return (
    <div className={styles.container} aria-label="Tariff Inspector and Schedule Selector">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h3>Electricity Tariffs &amp; Pass-Through Surcharges ({countryCode})</h3>
          <p>
            Kenya Power prices from StimaTracker. Base prices apply from {activeProfile.effectiveFrom}; monthly bill adjustments are dated separately.
          </p>
          <p>{sourceUnavailable ? "Live prices are unavailable. Showing previously bundled prices." : updatedAt ? `Base prices updated ${updatedAt.slice(0, 10)}.` : "Using bundled prices. No automatic update has been published yet."} <a href="/workspace/electricity-prices">Check price updates</a></p>
        </div>
        <div className={styles.modeSwitch} role="group" aria-label="Rate calculation mode">
          <button
            type="button"
            className={`${styles.modeButton} ${rateMode === "base" ? styles.modeButtonActive : ""}`}
            onClick={() => handleToggleMode("base")}
            title="Base energy consumption rate without fuel or forex adjustments"
          >
            Base Energy
          </button>
          <button
            type="button"
            className={`${styles.modeButton} ${rateMode === "all-in" ? styles.modeButtonActive : ""}`}
            onClick={() => handleToggleMode("all-in")}
            title={`Estimated bill rate using monthly adjustments from ${billMonth}`}
          >
            Estimated Bill ({billMonth})
          </button>
        </div>
      </div>

      <div className={styles.grid}>
        {tariffs.map((t) => {
          const isSelected = selectedSlug === t.slug;
          const tWin0 = t.structure.energyWindows[0];
          const tWin1 = t.structure.energyWindows.find(
            (w) => w.startHour >= 6 && w.startHour < 22,
          );
          const tBaseOffPeak = (tWin0?.pricePerKwhMinor ?? 0) / 100;
          const tBasePeak = tWin1 ? tWin1.pricePerKwhMinor / 100 : tBaseOffPeak;
          const tAllInOffPeak = computeAllInRate(tWin0?.pricePerKwhMinor ?? 0, t.structure.surcharges) / 100;
          const tAllInPeak = tWin1
            ? computeAllInRate(tWin1.pricePerKwhMinor, t.structure.surcharges) / 100
            : tAllInOffPeak;

          const pOffPeak = rateMode === "all-in" ? tAllInOffPeak : tBaseOffPeak;
          const pPeak = rateMode === "all-in" ? tAllInPeak : tBasePeak;
          const hasTou = t.structure.energyWindows.length > 1;

          return (
            <div
              key={t.slug}
              className={`${styles.card} ${isSelected ? styles.cardActive : ""}`}
              onClick={() => handleSelectTariff(t)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleSelectTariff(t);
                }
              }}
            >
              <div>
                <div className={styles.cardHeader}>
                  <span className={styles.cardTitle}>{t.customerClass}</span>
                  <span className={`${styles.badge} ${styles.badgeVerified}`}>KPLC</span>
                </div>
                <div className={styles.cardRates}>
                  {hasTou ? (
                    <>
                      <div>
                        Day / Peak: <strong>{pPeak.toFixed(2)} {currency}/kWh</strong>
                      </div>
                      <div>
                        Night / Off-Peak: <strong>{pOffPeak.toFixed(2)} {currency}/kWh</strong>
                      </div>
                    </>
                  ) : (
                    <div>
                      Flat Rate: <strong>{pOffPeak.toFixed(2)} {currency}/kWh</strong>
                    </div>
                  )}
                  {t.structure.demandChargeMinorPerKwMonth > 0 ? (
                    <div>
                      Demand: <strong>{(t.structure.demandChargeMinorPerKwMonth / 100).toLocaleString()} {currency}/kVA</strong>
                    </div>
                  ) : (
                    <div style={{ color: "var(--moss, #275d4a)", fontWeight: 600 }}>
                      No Demand Charge
                    </div>
                  )}
                </div>
              </div>
              {(() => {
                const isApplied = checkMatchesDraft(t, rateMode);
                return (
                  <div style={{ marginTop: "0.5rem", fontSize: "0.72rem", color: isApplied ? "var(--moss, #275d4a)" : "var(--muted, #5c6b64)", fontWeight: 700 }}>
                    {isApplied ? "Applied to Simulation" : isSelected ? "Selected (Click to Reapply)" : "Click to Apply"}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      {isTou && (
        <div className={styles.timelineWrap}>
          <div className={styles.timelineHeader}>
            <div className={styles.timelineTitle}>24-Hour Time of Use (TOU) Schedule</div>
            <div className={styles.timelineRateBadges}>
              <span className={styles.rateBadgeNight}>Night: {displayOffPeak.toFixed(2)} {currency}</span>
              <span className={styles.rateBadgeDay}>Day: {displayPeak.toFixed(2)} {currency}</span>
            </div>
          </div>
          <div className={styles.timelineBar}>
            <div
              className={styles.windowOffPeak}
              style={{ width: "25%" }}
              title="00:00 - 06:00 Off-Peak (Night)"
            >
              <span className={styles.windowLabel}>Off-Peak</span>
            </div>
            <div
              className={styles.windowPeak}
              style={{ width: "66.67%" }}
              title="06:00 - 22:00 Peak (Day)"
            >
              <span className={styles.windowLabel}>Peak (Day)</span>
            </div>
            <div
              className={styles.windowOffPeak}
              style={{ width: "8.33%" }}
              title="22:00 - 24:00 Off-Peak (Night)"
              aria-label="22:00 - 24:00 Off-Peak (Night)"
            />
          </div>
          <div className={styles.timelineTicks}>
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>
          <div className={styles.timelineLegend}>
            <span className={styles.legendItem}>
              <span className={styles.legendColorNight} />
              Off-Peak / Night (22:00-06:00)
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendColorDay} />
              Peak / Day (06:00-22:00)
            </span>
          </div>
        </div>
      )}

      <table className={styles.breakdownTable}>
        <thead>
          <tr>
            <th>Billing Concept</th>
            <th>Rate / Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Base Energy - High Rate (Peak)</th>
            <td>{basePeak.toFixed(2)} {currency}/kWh</td>
          </tr>
          {isTou && (
            <tr>
              <th>Base Energy - Low Rate (Off-Peak TOU)</th>
              <td>{baseOffPeak.toFixed(2)} {currency}/kWh</td>
            </tr>
          )}
          <tr>
            <th>Demand Charge</th>
            <td>
              {demandKva > 0 ? `${demandKva.toLocaleString()} ${currency}/kVA/mo` : "None (0.00 KES)"}
            </td>
          </tr>
          <tr>
            <th>Fuel Energy Cost (FCC)</th>
            <td>{(surcharges.fccPerKwhMinor / 100).toFixed(2)} {currency}/kWh</td>
          </tr>
          <tr>
            <th>Forex &amp; Inflation (FERFA + INFA)</th>
            <td>{((surcharges.ferfaPerKwhMinor + surcharges.infaPerKwhMinor) / 100).toFixed(2)} {currency}/kWh</td>
          </tr>
          <tr>
            <th>Regulatory &amp; Rural Levies (ERC + REP + WARMA)</th>
            <td>{surcharges.ercPerKwhMinor / 100} {currency} + {surcharges.repPercent}% REP + {surcharges.warmaPerKwhMinor / 100} {currency}</td>
          </tr>
          <tr>
            <th>Value Added Tax (VAT)</th>
            <td>{surcharges.vatPercent}% on energy &amp; fuel</td>
          </tr>
          <tr>
            <th>Effective All-In Rate Applied</th>
            <td>
              {rateMode === "all-in"
                ? `${displayPeak.toFixed(2)} (Peak) / ${displayOffPeak.toFixed(2)} (Off-Peak) ${currency}/kWh`
                : `${basePeak.toFixed(2)} (Peak) / ${baseOffPeak.toFixed(2)} (Off-Peak) ${currency}/kWh (Base)`}
            </td>
          </tr>
        </tbody>
      </table>

      <div className={styles.sourceFooter}>
        <span>
          Source: <a href="https://www.stimatracker.com/" target="_blank" rel="noopener noreferrer">StimaTracker</a>. Base schedule checked {activeProfile.lastReviewed}. Bill adjustments: {billMonth}.
        </span>
        <span>
          Status: <strong style={{ color: "var(--moss, #275d4a)" }}>KPLC tariff schedule applied</strong>
        </span>
      </div>
    </div>
  );
}
