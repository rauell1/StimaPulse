import type { ReactNode } from "react";
import styles from "./ui.module.css";

export function DataTableWrap({
  children,
  swipeHint = "Swipe the table to see all columns.",
  className,
}: {
  children: ReactNode;
  swipeHint?: string | null;
  className?: string;
}) {
  return (
    <div className={`${styles.tableWrap}${className ? ` ${className}` : ""}`}>
      {swipeHint && <p className={styles.tableSwipeHint}>{swipeHint}</p>}
      <div className={styles.tableScroll}>{children}</div>
    </div>
  );
}
