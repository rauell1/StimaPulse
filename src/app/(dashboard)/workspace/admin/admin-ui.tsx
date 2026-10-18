import type { ReactNode } from "react";

/**
 * Shared admin building blocks. Each renders the admin.css classes, so admin
 * pages stay consistent without repeating the markup.
 */

export type AdminPillTone = "plan" | "pro" | "ok" | "warn" | "danger" | "moss" | "strong";

/** A small status label, such as a plan tier or an account state. */
export function AdminPill({ tones = [], children }: { tones?: AdminPillTone[]; children: ReactNode }) {
  return <span className={["admin-pill", ...tones.map(tone => `is-${tone}`)].join(" ")}>{children}</span>;
}

/** A row of headline counts. `fill` stretches the tiles across the row. */
export function AdminStats({ stats, fill = false }: { stats: { label: string; value: ReactNode }[]; fill?: boolean }) {
  return (
    <div className={fill ? "admin-stats is-fill" : "admin-stats"}>
      {stats.map(stat => (
        <div key={stat.label} className="admin-stat">
          <div className="admin-stat-value">{stat.value}</div>
          <div className="admin-stat-label">{stat.label}</div>
        </div>
      ))}
    </div>
  );
}

/** A labelled figure in a panel, with an optional note underneath. */
export function AdminKpi({ label, value, foot, footTone, small = false, grow = false }: {
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  footTone?: "positive" | "plain";
  small?: boolean;
  grow?: boolean;
}) {
  return (
    <div className={grow ? "admin-panel is-grow" : "admin-panel"}>
      <div className="admin-kpi-label">{label}</div>
      <div className={small ? "admin-kpi-value is-small" : "admin-kpi-value"}>{value}</div>
      {foot !== undefined && <div className={footTone ? `admin-kpi-foot is-${footTone}` : "admin-kpi-foot"}>{foot}</div>}
    </div>
  );
}
