import type { ReactNode } from "react";
import styles from "./ui.module.css";

export type CardVariant = "surface" | "subtle" | "dark";
export type CardPadding = "sm" | "md" | "lg";

const VARIANT_CLASS: Record<CardVariant, string> = {
  surface: styles.cardSurface,
  subtle: styles.cardSubtle,
  dark: styles.cardDark,
};

const PAD_CLASS: Record<CardPadding, string> = {
  sm: styles.cardPadSm,
  md: styles.cardPadMd,
  lg: styles.cardPadLg,
};

export function Card({
  children,
  variant = "surface",
  padding = "md",
  className,
}: {
  children: ReactNode;
  variant?: CardVariant;
  padding?: CardPadding;
  className?: string;
}) {
  return (
    <div className={`${styles.card} ${VARIANT_CLASS[variant]} ${PAD_CLASS[padding]}${className ? ` ${className}` : ""}`}>
      {children}
    </div>
  );
}
