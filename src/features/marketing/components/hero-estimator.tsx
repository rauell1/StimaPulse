"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { estimateSolar, kwhFromBill } from "@/features/marketing/solar-estimate";
import styles from "@/features/marketing/home-open.module.css";

interface HeroEstimatorProps {
  rates: Parameters<typeof estimateSolar>[1];
  monthlyPeakSunHours: readonly number[];
  initialBillKes: number;
  daytimeSharePct: number;
  essentialKw: number;
  backupHours: number;
}

const whole = (value: number) => Math.round(value).toLocaleString("en-KE");

export function HeroEstimator({
  rates,
  monthlyPeakSunHours,
  initialBillKes,
  daytimeSharePct,
  essentialKw,
  backupHours,
}: HeroEstimatorProps) {
  const [billKes, setBillKes] = useState(initialBillKes);

  const estimate = useMemo(
    () =>
      estimateSolar(
        {
          monthlyKwh: kwhFromBill(billKes, rates),
          daytimeSharePct,
          essentialKw,
          backupHours,
          evType: "car",
          evCount: 0,
          evDailyKm: 0,
          evChargesInDaytime: true,
          coveragePct: 100,
        },
        rates,
        monthlyPeakSunHours,
      ),
    [billKes, rates, monthlyPeakSunHours, daytimeSharePct, essentialKw, backupHours],
  );

  const monthlySaving = Math.round(estimate.annualSavingsKes / 12);

  return (
    <figure className={styles.estimatorCard}>
      <div className={styles.estimatorHead}>
        <span className={styles.estimatorBadge}>Live estimator</span>
        <span className={styles.estimatorTariff}>Reviewed KPLC SC3</span>
      </div>

      <div className={styles.sliderBlock}>
        <div className={styles.sliderTop}>
          <label htmlFor="hero-bill-slider">Monthly electricity bill</label>
          <output htmlFor="hero-bill-slider" className={styles.monoStrong}>
            KES {whole(billKes)}
          </output>
        </div>
        <input
          id="hero-bill-slider"
          type="range"
          min={15_000}
          max={400_000}
          step={5_000}
          value={billKes}
          onChange={(event) => setBillKes(Number(event.target.value))}
          className={styles.rangeInput}
          aria-label="Monthly KPLC electricity bill in Kenyan Shillings"
        />
        <div className={styles.sliderTicks} aria-hidden="true">
          <span>KES 15k</span>
          <span>KES 100k</span>
          <span>KES 250k</span>
          <span>KES 400k</span>
        </div>
      </div>

      <dl className={styles.kpiGrid}>
        <div className={styles.kpiTile}>
          <dt>Solar array</dt>
          <dd className={styles.monoValue}>{estimate.pvKwp.toFixed(1)} kWp</dd>
          <small>{estimate.panelCount} panels · ~{whole(estimate.roofAreaM2)} m²</small>
        </div>
        <div className={styles.kpiTile}>
          <dt>Battery backup</dt>
          <dd className={styles.monoValue}>{estimate.batteryUsableKwh.toFixed(0)} kWh</dd>
          <small>{essentialKw} kW for {backupHours}h outage</small>
        </div>
        <div className={`${styles.kpiTile} ${styles.kpiHighlight}`}>
          <dt>Estimated monthly saving</dt>
          <dd className={styles.monoValue}>KES {whole(monthlySaving)}</dd>
          <small>Payback ~{estimate.paybackYears ? `${estimate.paybackYears.toFixed(1)} yrs` : "N/A"}</small>
        </div>
      </dl>

      <div className={styles.estimatorFoot}>
        <p>Live calculation using Kenya average solar resource.</p>
        <Link className={styles.estimatorLink} href="/tools/solar-calculator">
          Full calculator <span aria-hidden="true">→</span>
        </Link>
      </div>
    </figure>
  );
}
