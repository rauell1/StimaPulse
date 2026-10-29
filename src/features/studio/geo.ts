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

/**
 * Computes an inner setback margin ring scaled toward the centroid to
 * visually represent the usable PV installation zone inside the roof boundary.
 */
export function computeSetbackRing(ring: readonly LngLat[], surface: SiteSurface = "rooftop"): LngLat[] {
  if (ring.length < 3) return [];
  const centroid = ringCentroid(ring);
  if (!centroid) return [];
  const fraction = surface === "ground" ? 0.707 : 0.837;
  return ring.map(([lng, lat]) => [
    centroid[0] + (lng - centroid[0]) * fraction,
    centroid[1] + (lat - centroid[1]) * fraction,
  ]);
}

function orientation(p: LngLat, q: LngLat, r: LngLat): number {
  const val = (q[1] - p[1]) * (r[0] - q[0]) - (q[0] - p[0]) * (r[1] - q[1]);
  if (Math.abs(val) < 1e-12) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(p: LngLat, q: LngLat, r: LngLat): boolean {
  return (
    q[0] <= Math.max(p[0], r[0]) + 1e-12 &&
    q[0] >= Math.min(p[0], r[0]) - 1e-12 &&
    q[1] <= Math.max(p[1], r[1]) + 1e-12 &&
    q[1] >= Math.min(p[1], r[1]) - 1e-12
  );
}

/**
 * Returns true if line segments p1-q1 and p2-q2 intersect (excluding
 * shared endpoints).
 */
export function segmentsIntersectLngLat(p1: LngLat, q1: LngLat, p2: LngLat, q2: LngLat): boolean {
  const eps = 1e-9;
  const same = (a: LngLat, b: LngLat) => Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps;
  if (same(p1, p2) || same(p1, q2) || same(q1, p2) || same(q1, q2)) return false;

  const o1 = orientation(p1, q1, p2);
  const o2 = orientation(p1, q1, q2);
  const o3 = orientation(p2, q2, p1);
  const o4 = orientation(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(p1, p2, q1)) return true;
  if (o2 === 0 && onSegment(p1, q2, q1)) return true;
  if (o3 === 0 && onSegment(p2, p1, q2)) return true;
  if (o4 === 0 && onSegment(p2, q1, q2)) return true;

  return false;
}

/** Returns true if any non-adjacent edges in the closed ring intersect. */
export function hasSelfIntersection(ring: readonly LngLat[]): boolean {
  const n = ring.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a1 = ring[i];
    const a2 = ring[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(i - j) <= 1 || (i === 0 && j === n - 1)) continue;
      const b1 = ring[j];
      const b2 = ring[(j + 1) % n];
      if (segmentsIntersectLngLat(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

/**
 * Tests whether adding a next point to the current ring would cause
 * any newly created edges to cross existing polygon boundaries.
 */
export function wouldSelfIntersect(ring: readonly LngLat[], nextPoint: LngLat): boolean {
  const n = ring.length;
  if (n < 2) return false;
  const lastPoint = ring[n - 1];

  for (let i = 0; i < n - 2; i++) {
    if (segmentsIntersectLngLat(lastPoint, nextPoint, ring[i], ring[i + 1])) {
      return true;
    }
  }

  if (n >= 2) {
    for (let i = 1; i < n - 1; i++) {
      if (segmentsIntersectLngLat(nextPoint, ring[0], ring[i], ring[i + 1])) {
        return true;
      }
    }
  }

  return false;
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
