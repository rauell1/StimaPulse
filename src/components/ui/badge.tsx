import type { ReactNode } from "react";
import styles from "./ui.module.css";

export type BadgeVariant = "brand" | "solar" | "neutral" | "dark";

const VARIANT_CLASS: Record<BadgeVariant, string> = {
  brand: styles.badgeBrand,
  solar: styles.badgeSolar,
  neutral: styles.badgeNeutral,
  dark: styles.badgeDark,
};

export function Badge({
  children,
  variant = "brand",
  className,
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span className={`${styles.badge} ${VARIANT_CLASS[variant]}${className ? ` ${className}` : ""}`}>
      {children}
    </span>
  );
}
