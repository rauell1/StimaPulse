"use client";

import type { PersistedMultiDayOutlook } from "@/domain/schema";
import { slicePersistedOutlook } from "@/features/workspace/multi-day-slice";
import { MultiDayTimeline } from "./multi-day-timeline";

/**
 * The 7, 14, 30 and 60-day charts. The saved series is sent to the browser
 * once and sliced here; the shorter horizons are subsets of the longest, so
 * sending each slice separately nearly doubled the page's data.
 */
export function MultiDayHorizons({ outlook, horizons }: { outlook: PersistedMultiDayOutlook; horizons: readonly number[] }) {
  return horizons.map((days) => (
    <div className="report-outlook-horizon" key={days}>
      <h3>{days}-day outlook</h3>
      <MultiDayTimeline data={slicePersistedOutlook(outlook, days)} />
    </div>
  ));
}
