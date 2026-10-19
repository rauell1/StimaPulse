import type { EnergySlice } from "@/domain/energy-insights";

/**
 * Ring segments as SVG strokes: each arc's length is a share of pathLength 100,
 * so the chart needs no inline style. The track shows when there is no energy.
 */
function arcs(slices: EnergySlice[], total: number) {
  let offset = 0;
  return slices.map((slice) => {
    const share = total > 0 ? (slice.kwh / total) * 100 : 0;
    const arc = { slice, share, offset };
    offset += share;
    return arc;
  });
}

export function EnergyDonut({ title, centre, slices }: { title: string; centre: string; slices: EnergySlice[] }) {
  const total = slices.reduce((sum, slice) => sum + slice.kwh, 0);
  const description = slices.map((slice) => `${slice.label} ${total > 0 ? (slice.kwh / total * 100).toFixed(0) : "0"}% or ${slice.kwh.toFixed(1)} kilowatt-hours`).join(", ");
  return (
    <article className="energy-donut-card">
      <h3>{title}</h3>
      <div className="energy-donut" role="img" aria-label={`${title}: ${description}`}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="energy-donut-track" cx="50" cy="50" r="39.5" />
          {arcs(slices, total).filter((arc) => arc.share > 0).map(({ slice, share, offset }) => (
            <circle key={slice.label} cx="50" cy="50" r="39.5" pathLength={100} stroke={slice.color}
              strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={-offset} transform="rotate(-90 50 50)" />
          ))}
        </svg>
        <div><strong>{centre}</strong><span>{total.toFixed(1)} kWh</span></div>
      </div>
      <ul className="energy-donut-legend">
        {slices.map((slice) => <li key={slice.label}><svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill={slice.color} /></svg><span>{slice.label}</span><strong>{total > 0 ? (slice.kwh / total * 100).toFixed(0) : "0"}%</strong><small>{slice.kwh.toFixed(1)} kWh</small></li>)}
      </ul>
    </article>
  );
}
