/**
 * Site geometry for the Studio map: polygon area on the WGS84 sphere,
 * Web Mercator projection for the tile canvas, and the PV capacity a drawn
 * roof or ground area can hold.
 *
 * The area formula is the spherical ring area used by Turf.js (Chamberlain
 * and Duquette, "Some algorithms for polygons on a sphere", JPL 2007), so
 * results match `@turf/area` without shipping the dependency.
 */

/** [longitude, latitude] in decimal degrees, the GeoJSON order. */
export type LngLat = [number, number];

export type SiteSurface = "rooftop" | "ground";

const EARTH_RADIUS_M = 6_378_137;
const TILE_SIZE = 256;
const MAX_MERCATOR_LAT = 85.051_128_78;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Geodesic area of a closed ring in m² (the ring need not repeat its first vertex). */
export function polygonAreaM2(ring: readonly LngLat[]): number {
  const points = closedRing(ring).slice(0, -1);
  const n = points.length;
  if (n < 3) return 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const lower = points[i];
    const middle = points[(i + 1) % n];
    const upper = points[(i + 2) % n];
    total += (rad(upper[0]) - rad(lower[0])) * Math.sin(rad(middle[1]));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

/** Great-circle perimeter of a closed ring in metres. */
export function polygonPerimeterM(ring: readonly LngLat[]): number {
  const points = closedRing(ring);
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) total += haversineM(points[i], points[i + 1]);
  return total;
}

export function haversineM(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Vertex mean: adequate for the small, convex-ish outlines of a site. */
export function ringCentroid(ring: readonly LngLat[]): LngLat | null {
  if (ring.length === 0) return null;
  const [lng, lat] = ring.reduce<[number, number]>((sum, point) => [sum[0] + point[0], sum[1] + point[1]], [0, 0]);
  return [lng / ring.length, lat / ring.length];
}

function closedRing(ring: readonly LngLat[]): LngLat[] {
  if (ring.length < 3) return [...ring];
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first[0] === last[0] && first[1] === last[1] ? [...ring] : [...ring, first];
}

// --- Web Mercator (EPSG:3857) pixel space -----------------------------------

/** World pixel coordinates at `zoom` for 256 px tiles. */
export function projectToWorld([lng, lat]: LngLat, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const clamped = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  const sin = Math.sin(rad(clamped));
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

export function unprojectFromWorld(x: number, y: number, zoom: number): LngLat {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return [lng, lat];
}

/** Ground metres covered by one screen pixel at this latitude and zoom. */
export function metresPerPixel(lat: number, zoom: number): number {
  return (Math.cos(rad(lat)) * 2 * Math.PI * EARTH_RADIUS_M) / (TILE_SIZE * 2 ** zoom);
}

// --- PV capacity from area --------------------------------------------------

/**
 * Planning assumptions behind the area-to-capacity estimate. Rooftops lose
 * area to fire-access setbacks, parapets and plant; ground mounts lose it to
 * inter-row spacing (ground coverage ratio) and access tracks. Module
 * footprint follows from the module rating at a typical 22.5% efficiency.
 */
export const AREA_ASSUMPTIONS = {
  usableFraction: { rooftop: 0.7, ground: 0.5 } satisfies Record<SiteSurface, number>,
  moduleEfficiencyFrac: 0.225,
} as const;

export interface AreaCapacity {
  grossAreaM2: number;
  usableAreaM2: number;
  moduleAreaM2: number;
  moduleCount: number;
  maxKwp: number;
}

export function capacityFromArea(areaM2: number, surface: SiteSurface, moduleWatts: number): AreaCapacity {
  if (!Number.isFinite(areaM2) || areaM2 < 0) throw new Error("Area must be a non-negative number.");
  if (!Number.isFinite(moduleWatts) || moduleWatts <= 0) throw new Error("Module rating must be positive.");
  const usableAreaM2 = areaM2 * AREA_ASSUMPTIONS.usableFraction[surface];
  const moduleAreaM2 = moduleWatts / (1000 * AREA_ASSUMPTIONS.moduleEfficiencyFrac);
  const moduleCount = Math.floor(usableAreaM2 / moduleAreaM2);
  return {
    grossAreaM2: areaM2,
    usableAreaM2,
    moduleAreaM2,
    moduleCount,
    maxKwp: (moduleCount * moduleWatts) / 1000,
  };
}
