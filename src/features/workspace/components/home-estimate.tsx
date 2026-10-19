"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { SizingCatalog } from "@/domain/sizing";
import { formatCurrencyAmount, formatNumber } from "@/lib/format";
import { estimateInputs, runQuickSizing } from "../quick-sizing";
import { NumberField } from "./assessment-controls";
import { LevelEyebrow, LevelNote } from "./level-badge";
import styles from "./home-estimate.module.css";

const num = (value: number, digits = 1) => formatNumber(value, "KE", { maximumFractionDigits: digits });

/** Home's three-question sizer: size, backup and electricity price give a system, a price and a payback. */
export function HomeEstimate({ catalog, defaultTariffMajor }: { catalog: SizingCatalog; defaultTariffMajor: number }) {
  const [kw, setKw] = useState(5);
  const [backupHours, setBackupHours] = useState(4);
  const [tariffMajor, setTariffMajor] = useState(defaultTariffMajor);

  const result = useMemo(() => {
    try {
      return runQuickSizing(estimateInputs(catalog, { kw, backupHours, tariffMajor }), catalog);
    } catch (error) {
      return { error: error instanceof Error ? error.message : "This size cannot be built from the catalog." };
    }
  }, [catalog, kw, backupHours, tariffMajor]);

  const query = new URLSearchParams({ kw: String(kw), backup: String(backupHours), ...(tariffMajor > 0 ? { tariff: String(tariffMajor) } : {}) });
  let answer = "Enter a system size of at least 1 kW.";
  if ("sizing" in result) {
    const { sizing, savings } = result;
    const { units, product } = sizing.inverter;
    const inverter = units > 1 ? `${units} × ${num(product.ratedAcKw)} kW ${product.brand} inverters` : `a ${num(product.ratedAcKw)} kW ${product.brand} inverter`;
    const battery = sizing.battery.nameplateKwh > 0 ? ` and ${num(sizing.battery.nameplateKwh)} kWh of battery` : "";
    const payback = !savings ? " Add your electricity price to see the payback."
      : savings.paybackYears === null ? " At this price it does not pay for itself within 25 years."
        : ` It pays for itself in about ${num(savings.paybackYears)} years.`;
    answer = `${num(sizing.pv.actualKwp)} kWp of solar panels with ${inverter}${battery} costs about ${formatCurrencyAmount(sizing.cost.total, "KES")} installed, including VAT.${payback}`;
  } else if (kw >= 1) answer = result.error;

  return <section id="quick-estimate" className={`ws-card ${styles.card}`} aria-labelledby="home-estimate-title">
    <div className={styles.intro}>
      <LevelEyebrow level={1} />
      <h2 id="home-estimate-title">What would a solar system cost?</h2>
      <p className="ws-muted">Answer three questions. StimaPulse picks the equipment from your catalog and prices it.</p>
      <LevelNote level={1} />
    </div>
    <div className={`ws-form ${styles.questions}`}>
      <NumberField label="System size" suffix="kW" value={kw} min={1} step={1} hint="Roughly your peak power use." onChange={setKw} />
      <NumberField label="Backup in a power cut" suffix="hours" value={backupHours} max={48} step={1} hint="0 for no battery." onChange={setBackupHours} />
      <NumberField label="Electricity price" suffix="KES/kWh" value={tariffMajor} step={0.5} blankWhenZero placeholder="From your bill" hint="All-in price per kWh on the bill." onChange={setTariffMajor} />
    </div>
    <p className={styles.answer} aria-live="polite">{answer}</p>
    <div className={styles.actions}>
      <Link className="primary-button" href={`/workspace/quick-sizing?${query}`}>See the full quote</Link>
      <span className="ws-muted">Equipment list, cable sizes and engineering checks, ready to save as a proposal.</span>
    </div>
  </section>;
}
