"use client";

import { useState } from "react";
import type { PersistedMultiDayOutlook } from "@/domain/schema";
import { slicePersistedOutlook } from "@/features/workspace/multi-day-slice";
import { MultiDayTimeline } from "./multi-day-timeline";

/**
 * The 7, 14, 30 and 60-day charts, one at a time behind a horizon switch so
 * the report does not stack four near-identical charts. The saved series is
 * sent to the browser once and sliced here; the shorter horizons are subsets
 * of the longest, so sending each slice separately nearly doubled the page's data.
 */
export function MultiDayHorizons({ outlook, horizons }: { outlook: PersistedMultiDayOutlook; horizons: readonly number[] }) {
  const [days, setDays] = useState(horizons[0]);
  return (
    <div className="report-outlook-horizon">
      <div className="report-outlook-switch" role="group" aria-label="Outlook length">
        {horizons.map((option) => (
          <button key={option} type="button" aria-pressed={option === days} onClick={() => setDays(option)}>
            {option} days
          </button>
        ))}
      </div>
      <h3>{days}-day outlook</h3>
      <MultiDayTimeline key={days} data={slicePersistedOutlook(outlook, days)} />
    </div>
  );
}
