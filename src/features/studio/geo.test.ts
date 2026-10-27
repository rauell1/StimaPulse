import { describe, expect, it } from "vitest";
import { capacityFromArea, haversineM, metresPerPixel, polygonAreaM2, polygonPerimeterM, projectToWorld, ringCentroid, unprojectFromWorld, type LngLat } from "./geo";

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
