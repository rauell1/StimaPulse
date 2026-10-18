import type { ReactNode } from "react";
import type { getBoreholeDetail } from "@/features/water/queries";

/** Shared pieces of the borehole page and its tabs. */

export type BoreholeDetail = NonNullable<Awaited<ReturnType<typeof getBoreholeDetail>>>;

/** Everything a borehole tab reads: the stored detail plus the yield figures derived from it. */
export function boreholeView(detail: BoreholeDetail, boreholeId: string, canWrite: boolean) {
  const { borehole, tests } = detail;
  const latestTest = tests[0] ?? null;
  const safeYield = borehole.safeDesignYieldM3H ?? latestTest?.safeDesignYieldM3H ?? null;
  const maxHours = borehole.maxPumpingHoursDay ?? latestTest?.maxPumpingHoursDay ?? null;
  const dailySafeProduction = safeYield && maxHours ? safeYield * maxHours : null;
  const demandCoverageOk = dailySafeProduction && borehole.demandM3Day
    ? borehole.demandM3Day <= dailySafeProduction
    : null;
  return { ...detail, boreholeId, canWrite, latestTest, safeYield, maxHours, dailySafeProduction, demandCoverageOk };
}

export type BoreholeView = ReturnType<typeof boreholeView>;

export function fmt(value: number | null | undefined, unit: string, decimals = 2) {
  return value == null ? "-" : `${value.toFixed(decimals)} ${unit}`;
}

export function fmtDate(value: string | null | undefined) {
  return value ?? "-";
}

export function Kv({ label, value }: { label: string; value: string }) {
  return (
    <div className="borehole-kv">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** A titled workspace card with an optional action beside the heading. */
export function Section({ title, eyebrow, children, action }: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="ws-card">
      <div className="water-section-head">
        <div>
          {eyebrow && <p className="eyebrow"><span />{eyebrow}</p>}
          <h2>{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
