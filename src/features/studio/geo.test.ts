import { describe, expect, it } from "vitest";
import {
  capacityFromArea,
  computeSetbackRing,
  hasSelfIntersection,
  haversineM,
  metresPerPixel,
  polygonAreaM2,
  polygonPerimeterM,
  projectToWorld,
  ringCentroid,
  segmentsIntersectLngLat,
  unprojectFromWorld,
  wouldSelfIntersect,
  type LngLat,
} from "./geo";

/**
 * A square of `side` metres near Nairobi on the same sphere the area formula
 * uses (Turf's 6,378,137 m radius), so the check isolates the algorithm from
 * the sphere-versus-ellipsoid difference (about 0.7% near the equator).
 */
const DEGREE_M = (2 * Math.PI * 6_378_137) / 360;
function square(side: number, lat = -1.2921, lng = 36.8219): LngLat[] {
  const dLat = side / DEGREE_M;
  const dLng = side / (DEGREE_M * Math.cos((lat * Math.PI) / 180));
  return [[lng, lat], [lng + dLng, lat], [lng + dLng, lat + dLat], [lng, lat + dLat]];
}

describe("polygon geometry", () => {
  it("measures a 50 m square to within 0.1%", () => {
    expect(polygonAreaM2(square(50))).toBeGreaterThan(2500 * 0.999);
    expect(polygonAreaM2(square(50))).toBeLessThan(2500 * 1.001);
    expect(polygonPerimeterM(square(50))).toBeCloseTo(200, -0.5);
  });

  it("is independent of winding direction and of an explicit closing vertex", () => {
    const ring = square(30);
    const area = polygonAreaM2(ring);
    expect(polygonAreaM2([...ring].reverse())).toBeCloseTo(area, 6);
    expect(polygonAreaM2([...ring, ring[0]])).toBeCloseTo(area, 6);
  });

  it("returns zero below three vertices", () => {
    expect(polygonAreaM2(square(30).slice(0, 2))).toBe(0);
    expect(ringCentroid([])).toBeNull();
  });

  it("matches a known great-circle distance", () => {
    // Nairobi to Mombasa is about 440 km.
    expect(haversineM([36.8219, -1.2921], [39.6682, -4.0435]) / 1000).toBeGreaterThan(430);
    expect(haversineM([36.8219, -1.2921], [39.6682, -4.0435]) / 1000).toBeLessThan(450);
  });

  it("round-trips Web Mercator projection", () => {
    const point: LngLat = [36.8219, -1.2921];
    const world = projectToWorld(point, 17);
    const back = unprojectFromWorld(world.x, world.y, 17);
    expect(back[0]).toBeCloseTo(point[0], 8);
    expect(back[1]).toBeCloseTo(point[1], 8);
    expect(metresPerPixel(0, 0)).toBeCloseTo(156_543.03, 1);
  });
});

describe("capacity from area", () => {
  it("applies the rooftop usable fraction and module footprint", () => {
    const result = capacityFromArea(1000, "rooftop", 620);
    expect(result.usableAreaM2).toBeCloseTo(700, 6);
    expect(result.moduleAreaM2).toBeCloseTo(620 / 225, 6);
    expect(result.moduleCount).toBe(Math.floor(700 / (620 / 225)));
    expect(result.maxKwp).toBeCloseTo((result.moduleCount * 620) / 1000, 6);
  });

  it("packs less onto the ground than onto a roof of the same size", () => {
    expect(capacityFromArea(1000, "ground", 620).maxKwp).toBeLessThan(capacityFromArea(1000, "rooftop", 620).maxKwp);
  });

  it("rejects invalid inputs", () => {
    expect(() => capacityFromArea(-1, "rooftop", 620)).toThrow();
    expect(() => capacityFromArea(10, "rooftop", 0)).toThrow();
  });
});

describe("setback margin ring", () => {
  it("scales inward to reflect rooftop and ground usable fractions", () => {
    const ring = square(40);
    const roofSetback = computeSetbackRing(ring, "rooftop");
    const groundSetback = computeSetbackRing(ring, "ground");

    expect(roofSetback).toHaveLength(4);
    expect(groundSetback).toHaveLength(4);

    const fullArea = polygonAreaM2(ring);
    const roofArea = polygonAreaM2(roofSetback);
    const groundArea = polygonAreaM2(groundSetback);

    // 0.837^2 is approx 0.70 (rooftop 70% usable)
    expect(roofArea / fullArea).toBeCloseTo(0.70, 2);
    // 0.707^2 is approx 0.50 (ground 50% usable)
    expect(groundArea / fullArea).toBeCloseTo(0.50, 2);
  });

  it("returns an empty ring when fewer than three points are provided", () => {
    expect(computeSetbackRing([])).toEqual([]);
    expect(computeSetbackRing([[36.8, -1.2]])).toEqual([]);
  });
});

describe("self-intersection prevention", () => {
  it("detects when two line segments intersect strictly", () => {
    const a: LngLat = [0, 0];
    const b: LngLat = [2, 2];
    const c: LngLat = [0, 2];
    const d: LngLat = [2, 0];
    expect(segmentsIntersectLngLat(a, b, c, d)).toBe(true);
  });

  it("does not report intersection for segments sharing a vertex", () => {
    const a: LngLat = [0, 0];
    const b: LngLat = [1, 1];
    const c: LngLat = [2, 0];
    expect(segmentsIntersectLngLat(a, b, b, c)).toBe(false);
  });

  it("flags bowtie or self-crossing polygons", () => {
    // Normal quad: (0,0) -> (2,0) -> (2,2) -> (0,2)
    const normalQuad: LngLat[] = [[0, 0], [2, 0], [2, 2], [0, 2]];
    expect(hasSelfIntersection(normalQuad)).toBe(false);

    // Bowtie quad: (0,0) -> (2,2) -> (2,0) -> (0,2) crosses itself
    const bowtieQuad: LngLat[] = [[0, 0], [2, 2], [2, 0], [0, 2]];
    expect(hasSelfIntersection(bowtieQuad)).toBe(true);
  });

  it("predicts if a candidate point would cause self-intersection", () => {
    const ring: LngLat[] = [[0, 0], [2, 0], [2, 2]];
    // Point [0, 2] completes a clean rectangle
    expect(wouldSelfIntersect(ring, [0, 2])).toBe(false);

    // Point [1, -1] crosses edge (0,0)->(2,0)
    expect(wouldSelfIntersect(ring, [1, -1])).toBe(true);
  });
});
