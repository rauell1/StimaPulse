import type { PersistedMultiDayOutlook } from "@/domain/schema";
import type { MultiDayResult } from "./multi-day";

// Kept apart from multi-day.ts (which imports the engine) so browser code can
// slice a saved outlook without bundling the simulation.
export function slicePersistedOutlook(
  outlook: PersistedMultiDayOutlook,
  days: number,
): MultiDayResult {
  const selectedDays = Math.max(1, Math.min(days, outlook.days));
  const points = outlook.points.filter((point) => point.day <= selectedDays);
  const daily = outlook.daily.filter((day) => day.day <= selectedDays);
  return {
    days: selectedDays,
    points,
    daily,
    totalSolarKwh: daily.reduce((sum, day) => sum + day.solarKwh, 0),
    totalDemandKwh: daily.reduce((sum, day) => sum + day.demandKwh, 0),
    totalGridImportKwh: daily.reduce((sum, day) => sum + day.gridImportKwh, 0),
    minSocFrac: Math.min(...daily.map((day) => day.minSocFrac)),
    maxSocFrac: Math.max(...daily.map((day) => day.maxSocFrac)),
    latest: null,
  };
}
