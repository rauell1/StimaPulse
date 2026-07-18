import type { EnergySlice } from "@/domain/energy-insights";

function gradient(slices: EnergySlice[]): string {
  const total = slices.reduce((sum, slice) => sum + slice.kwh, 0);
  if (total <= 0) return "#e5e7e1";
  let offset = 0;
  const stops = slices.map((slice) => {
    const start = (offset / total) * 100;
    offset += slice.kwh;
    return `${slice.color} ${start.toFixed(3)}% ${(offset / total * 100).toFixed(3)}%`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

export function EnergyDonut({ title, centre, slices }: { title: string; centre: string; slices: EnergySlice[] }) {
  const total = slices.reduce((sum, slice) => sum + slice.kwh, 0);
  const description = slices.map((slice) => `${slice.label} ${total > 0 ? (slice.kwh / total * 100).toFixed(0) : "0"}% or ${slice.kwh.toFixed(1)} kilowatt-hours`).join(", ");
  return (
    <article className="energy-donut-card">
      <h3>{title}</h3>
      <div className="energy-donut" style={{ background: gradient(slices) }} role="img" aria-label={`${title}: ${description}`}>
        <div><strong>{centre}</strong><span>{total.toFixed(1)} kWh</span></div>
      </div>
      <ul className="energy-donut-legend">
        {slices.map((slice) => <li key={slice.label}><i style={{ background: slice.color }} /><span>{slice.label}</span><strong>{total > 0 ? (slice.kwh / total * 100).toFixed(0) : "0"}%</strong><small>{slice.kwh.toFixed(1)} kWh</small></li>)}
      </ul>
    </article>
  );
}
