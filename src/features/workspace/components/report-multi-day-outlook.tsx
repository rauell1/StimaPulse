import type { PersistedMultiDayOutlook } from "@/domain/schema";
import { slicePersistedOutlook } from "@/features/workspace/multi-day";
import { MultiDayTimeline } from "./multi-day-timeline";
import { ReportSection } from "./report-section";

const HORIZONS = [7, 14, 30, 60] as const;

export function ReportMultiDayOutlook({ outlook }: { outlook: PersistedMultiDayOutlook }) {
  const worstRenewableDay = outlook.daily.reduce((worst, day) => {
    const share = day.demandKwh > 0 ? Math.min(1, day.solarKwh / day.demandKwh) : 0;
    return share < worst.share ? { day: day.day, share } : worst;
  }, { day: 1, share: 1 });
  const gridDays = outlook.daily.filter((day) => day.gridImportKwh > 0.01).length;

  return (
    <ReportSection title="The next few weeks" className="report-outlook">
      <p>
        This deterministic 60-day series was stored with the calculation run. It is not recalculated from current settings, so this report remains reproducible.
      </p>
      <dl className="preview-kpis report-outlook-kpis">
        <div><dt>Worst modeled renewable day</dt><dd>Day {worstRenewableDay.day}: {(worstRenewableDay.share * 100).toFixed(0)}%</dd></div>
        <div><dt>Days using grid energy</dt><dd>{gridDays} of {outlook.days}</dd></div>
        <div><dt>Battery SOC range</dt><dd>{(outlook.minSocFrac * 100).toFixed(0)}% to {(outlook.maxSocFrac * 100).toFixed(0)}%</dd></div>
      </dl>
      {HORIZONS.map((days) => {
        const data = slicePersistedOutlook(outlook, days);
        return (
          <div className="report-outlook-horizon" key={days}>
            <h3>{days}-day outlook</h3>
            <MultiDayTimeline data={data} />
          </div>
        );
      })}
    </ReportSection>
  );
}
