import type { ReactNode } from "react";
import styles from "./ui.module.css";

export function SectionHeader({
  id,
  kicker,
  title,
  subtitle,
  action,
  className,
}: {
  id?: string;
  kicker?: string;
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`${styles.sectionHeader}${className ? ` ${className}` : ""}`}>
      <div className={styles.sectionHeaderMain}>
        {kicker && <p className={styles.sectionKicker}>{kicker}</p>}
        <h2 id={id} className={styles.sectionTitle}>
          {title}
        </h2>
        {subtitle && <p className={styles.sectionSubtitle}>{subtitle}</p>}
      </div>
      {action && <div className={styles.sectionAction}>{action}</div>}
    </div>
  );
}
