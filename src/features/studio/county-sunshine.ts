import { COUNTIES, type County } from "@/features/marketing/counties";
import type { PlanDraft } from "@/features/workspace/plan-draft";
import { ringCentroid, type LngLat } from "./geo";
import type { StudioSite } from "./types";

/**
 * County-smart sunshine: the Studio loads the NASA POWER record for the
 * site's county town on its own, so a planner never has to pick a source.
 * Site-specific satellite data or typed values always win over it.
 */

export { COUNTIES, type County };

/** The county whose headquarters town is closest to the point. */
export function nearestCounty([lng, lat]: LngLat): County {
  const distance = (county: County) => Math.hypot(county.lat - lat, (county.lng - lng) * Math.cos((lat * Math.PI) / 180));
  return COUNTIES.reduce((best, county) => (distance(county) < distance(best) ? county : best));
}

/** The chosen county, else the county the drawn outline sits in (nearest town), else none. */
export function siteCounty(site: Pick<StudioSite, "countySlug" | "ring">): County | null {
  if (site.countySlug) return COUNTIES.find(county => county.slug === site.countySlug) ?? null;
  const centroid = ringCentroid(site.ring);
  return centroid ? nearestCounty(centroid) : null;
}

/**
 * Whether to (re)load the county record: when the draft still uses the
 * national average, or when the current values came from an earlier
 * automatic county load and the county has since changed. A county already
 * tried (even if the lookup failed) is not tried again.
 */
export function shouldLoadCountySunshine(draft: Pick<PlanDraft, "solarSource">, loadedFor: string | null, county: County | null): county is County {
  if (!county || loadedFor === county.slug) return false;
  if (draft.solarSource === null) return true;
  return loadedFor !== null;
}

export function countySourceLabel(source: string, county: County): string {
  return `${source}, ${county.town} (${county.name} County)`.slice(0, 300);
}
