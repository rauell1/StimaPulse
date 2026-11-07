/**
 * Numbers carried into the Design studio from a quick estimate (the public
 * calculator, or an old Quick quote or Full assessment link), so nothing the
 * planner already entered is lost on the way in.
 */
export interface StudioPrefill {
  dailyKwh?: number;
  backupHours?: number;
  essentialKw?: number;
  /** Electricity price per kWh, in major units (KES). */
  tariffMajor?: number;
}

type Query = Partial<Record<"daily" | "backup" | "essential" | "tariff", string | undefined>>;

function inRange(raw: string | undefined, min: number, max: number): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value >= min && value <= max ? value : undefined;
}

export function studioPrefillFromQuery(query: Query): StudioPrefill | null {
  const prefill: StudioPrefill = {
    dailyKwh: inRange(query.daily, 1, 100_000),
    backupHours: inRange(query.backup, 0, 72),
    essentialKw: inRange(query.essential, 0, 10_000),
    tariffMajor: inRange(query.tariff, 0, 1000),
  };
  const kept = Object.fromEntries(Object.entries(prefill).filter(([, value]) => value !== undefined)) as StudioPrefill;
  return Object.keys(kept).length > 0 ? kept : null;
}

export function studioHrefWith(prefill: StudioPrefill): string {
  const query = new URLSearchParams();
  if (prefill.dailyKwh) query.set("daily", String(Math.round(prefill.dailyKwh)));
  if (prefill.backupHours) query.set("backup", String(Math.round(prefill.backupHours * 2) / 2));
  if (prefill.essentialKw) query.set("essential", String(Math.round(prefill.essentialKw * 10) / 10));
  if (prefill.tariffMajor) query.set("tariff", String(Math.round(prefill.tariffMajor * 10) / 10));
  const text = query.toString();
  return text ? `/workspace/studio?${text}` : "/workspace/studio";
}
