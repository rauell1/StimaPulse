"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { SizingCatalog } from "@/domain/sizing";
import { formatCurrencyAmount, formatNumber } from "@/lib/format";
import { estimateInputs, runQuickSizing } from "../quick-sizing";
import { NumberField } from "./assessment-controls";
import { getLevelInfo } from "../glossary";
import { LevelBadge } from "./level-badge";
import styles from "./choose-depth.module.css";

const num = (value: number, digits = 1) =>
  formatNumber(value, "KE", { maximumFractionDigits: digits });

export interface ChooseDepthPlanInfo {
  name: string;
  calculationsPerMonth: number;
}

export function ChooseDepth({
  catalog,
  defaultTariffMajor,
  plan,
}: {
  catalog: SizingCatalog;
  defaultTariffMajor: number;
  plan: ChooseDepthPlanInfo;
}) {
  const [kw, setKw] = useState(5);
  const [backupHours, setBackupHours] = useState(4);
  const [tariffMajor, setTariffMajor] = useState(defaultTariffMajor);

  const result = useMemo(() => {
    try {
      return runQuickSizing(
        estimateInputs(catalog, { kw, backupHours, tariffMajor }),
        catalog,
      );
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "This size cannot be built from the catalog.",
      };
    }
  }, [catalog, kw, backupHours, tariffMajor]);

  const query = new URLSearchParams({
    kw: String(kw),
    backup: String(backupHours),
    ...(tariffMajor > 0 ? { tariff: String(tariffMajor) } : {}),
  });

  let answerHero: { amount: string; label: string } | null = null;
  let answerDetails = "Enter a system size of at least 1 kW.";
  if ("sizing" in result) {
    const { sizing, savings } = result;
    const { units, product } = sizing.inverter;
    const inverter =
      units > 1
        ? `${units} × ${num(product.ratedAcKw)} kW ${product.brand} inverters`
        : `a ${num(product.ratedAcKw)} kW ${product.brand} inverter`;
    const battery =
      sizing.battery.nameplateKwh > 0
        ? ` and ${num(sizing.battery.nameplateKwh)} kWh of battery`
        : "";
    const payback = !savings
      ? "Add your electricity price to see the payback."
      : savings.paybackYears === null
        ? "At this price it does not pay for itself within 25 years."
        : `It pays for itself in about ${num(savings.paybackYears)} years.`;

    answerHero = {
      amount: formatCurrencyAmount(sizing.cost.total, "KES"),
      label: "estimated budget (incl. VAT)",
    };
    answerDetails = `${num(sizing.pv.actualKwp)} kWp solar with ${inverter}${battery}. ${payback}`;
  } else if (kw >= 1) {
    answerDetails = result.error;
  }

  const allowanceFormatted = formatNumber(plan.calculationsPerMonth, "KE");

  return (
    <section className={styles.section} aria-labelledby="choose-depth-title">
      <div className={styles.sectionHeader}>
        <p className="eyebrow"><span /> Choose how deep to go</p>
        <p id="choose-depth-title" className={styles.lede}>
          Start quick, go deeper when you need to. Everything from the Quick quote carries into the full assessment.
        </p>
      </div>

      <div className={styles.grid}>
        {/* Card A: Quick estimate and quote */}
        <article id="quick-estimate" className={styles.cardA} aria-labelledby="card-a-title">
          <div className={styles.cardHead}>
            <LevelBadge level={1} />
            <h3 id="card-a-title">Quick estimate and quote</h3>
            <p className={styles.descA}>
              Get a system, a price and a payback in under a minute. Good for a first conversation with a customer.
            </p>
          </div>

          <div className={styles.cardBody}>
            <div className={`ws-form ${styles.questions}`}>
              <NumberField
                label="System size"
                suffix="kW"
                value={kw}
                min={1}
                step={1}
                hint="Estimated peak power."
                onChange={setKw}
              />
              <NumberField
                label="Backup target"
                suffix="hours"
                value={backupHours}
                max={48}
                step={1}
                hint="0 for no battery backup."
                onChange={setBackupHours}
              />
              <NumberField
                label="Electricity price"
                suffix="KES/kWh"
                value={tariffMajor}
                step={0.5}
                blankWhenZero
                placeholder="From your bill"
                hint="From your KPLC bill."
                onChange={setTariffMajor}
              />
            </div>

            <div className={styles.answerCard} aria-live="polite">
              {answerHero ? (
                <>
                  <div className={styles.answerHero}>
                    <span className={styles.answerAmount}>{answerHero.amount}</span>
                    <span className={styles.answerLabel}>{answerHero.label}</span>
                  </div>
                  <p className={styles.answerText}>{answerDetails}</p>
                </>
              ) : (
                <p className={styles.answerText}>{answerDetails}</p>
              )}
            </div>
          </div>

          <div className={styles.cardFooter}>
            <div className={styles.actionsA}>
              <Link
                className="primary-button"
                href={`/workspace/quick-sizing?${query}`}
              >
                {getLevelInfo(1).nextStepLabel} <span aria-hidden="true">→</span>
              </Link>
            </div>
            <p className={styles.noteA}>Estimate only, not saved.</p>
          </div>
        </article>

        {/* Card B: Full assessment and simulation */}
        <article className={styles.cardB} aria-labelledby="card-b-title">
          <div className={styles.cardHead}>
            <LevelBadge level={3} variant="dark" />
            <h3 id="card-b-title">Full assessment and simulation</h3>
            <p className={styles.descB}>
              Work with your real data: bills or meter readings, hourly solar for your site, tariffs, outages and EV charging. Saved and versioned for proposals.
            </p>
          </div>

          <div className={styles.cardBody}>
            <ul className={styles.featureList} aria-label="Included in full assessment">
              <li>
                <span className={styles.checkIcon} aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <path d="M3 8.5L6.5 12L13 4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <div>
                  <strong>Calculated savings and payback</strong>
                  <span>8,760-hour annual simulation with seasonal solar and tariffs</span>
                </div>
              </li>
              <li>
                <span className={styles.checkIcon} aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <path d="M3 8.5L6.5 12L13 4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <div>
                  <strong>Proposal in your branding</strong>
                  <span>Bankable boardroom deliverables ready to share with clients</span>
                </div>
              </li>
              <li>
                <span className={styles.checkIcon} aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <path d="M3 8.5L6.5 12L13 4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <div>
                  <strong>Supplier quotes and bill of materials</strong>
                  <span>Standardized equipment requirements for installer bidding</span>
                </div>
              </li>
              <li>
                <span className={styles.checkIcon} aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <path d="M3 8.5L6.5 12L13 4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <div>
                  <strong>Simulation of changes</strong>
                  <span>Test equipment, storage capacity and generator backup live</span>
                </div>
              </li>
            </ul>
          </div>

          <div className={styles.cardFooter}>
            <div className={styles.actionsB}>
              <Link className={styles.primaryOnDark} href="/workspace/plan">
                Start a full assessment <span aria-hidden="true">→</span>
              </Link>
              <Link className={styles.secondaryOnDark} href="/workspace/simulate">
                Try simulator
              </Link>
            </div>
            <p className={styles.noteB}>
              Uses one calculation from your monthly allowance ({allowanceFormatted} a month on {plan.name}) when you calculate.
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
