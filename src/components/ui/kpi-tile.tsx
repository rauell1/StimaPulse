import type { ReactNode } from "react";
import styles from "./ui.module.css";

export type KpiTone = "default" | "brand" | "dark" | "solar";

const TONE_CLASS: Record<KpiTone, string> = {
  default: "",
  brand: styles.kpiBrand,
  dark: styles.kpiDark,
  solar: styles.kpiSolar,
};

export function KpiGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`${styles.kpiGrid}${className ? ` ${className}` : ""}`}>{children}</div>;
}

export function KpiTile({
  label,
  value,
  detail,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: KpiTone;
  className?: string;
}) {
  const toneClass = TONE_CLASS[tone];
  return (
    <div className={`${styles.kpiTile}${toneClass ? ` ${toneClass}` : ""}${className ? ` ${className}` : ""}`}>
      <p className={styles.kpiLabel}>{label}</p>
      <p className={styles.kpiValue}>{value}</p>
      {detail && <p className={styles.kpiDetail}>{detail}</p>}
    </div>
  );
}
