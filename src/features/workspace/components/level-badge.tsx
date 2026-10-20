import Link from "next/link";
import { getLevelInfo, LEVEL_3_STEP_BACK, type DepthLevel } from "../glossary";
import styles from "./level-badge.module.css";

export function LevelBadge({
  level,
  className,
  variant = "default",
}: {
  level: DepthLevel;
  className?: string;
  variant?: "default" | "dark";
}) {
  const info = getLevelInfo(level);
  return (
    <span
      className={`${styles.badge} ${variant === "dark" ? styles.badgeDark : ""} ${className ?? ""}`.trim()}
    >
      <span className={styles.dot} aria-hidden="true" />
      {info.name}
    </span>
  );
}

export function LevelEyebrow({
  level,
  children,
  className,
}: {
  level: DepthLevel;
  children?: React.ReactNode;
  className?: string;
}) {
  const info = getLevelInfo(level);
  return (
    <p className={`eyebrow ${className ?? ""}`.trim()}>
      <span aria-hidden="true" />
      {children ?? info.name}
    </p>
  );
}

export function LevelNote({
  level,
  className,
}: {
  level: DepthLevel;
  className?: string;
}) {
  const info = getLevelInfo(level);
  return (
    <p className={`${styles.note} ${className ?? ""}`.trim()}>
      {info.note}
    </p>
  );
}

export function LevelStepBack({
  href = LEVEL_3_STEP_BACK.href,
  className,
}: {
  href?: string;
  className?: string;
}) {
  return (
    <p className={`${styles.stepBack} ${className ?? ""}`.trim()}>
      {LEVEL_3_STEP_BACK.lead}{" "}
      <Link href={href} className="text-link">
        {LEVEL_3_STEP_BACK.linkLabel}
      </Link>
    </p>
  );
}
