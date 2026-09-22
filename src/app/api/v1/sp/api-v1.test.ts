import { describe, it, expect } from "vitest";
import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import { GET as getTariffs } from "@/app/api/v1/sp/tariffs/route";
import { GET as getComponents } from "@/app/api/v1/sp/components/route";
import { POST as postSimulate } from "@/app/api/v1/sp/simulate/route";

describe("Public Developer API Suite", () => {
  describe("GET /api/openapi.json", () => {
    it("returns valid OpenAPI 3.1.0 specification", async () => {
      const res = await getOpenApi();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.openapi).toBe("3.1.0");
      expect(json.info.title).toBeDefined();
      expect(json.paths["/api/v1/sp/battery/health"]).toBeDefined();
      expect(json.paths["/api/v1/sp/simulate"]).toBeDefined();
      expect(json.paths["/api/v1/sp/tariffs"]).toBeDefined();
      expect(json.paths["/api/v1/sp/components"]).toBeDefined();
    });
  });

  describe("GET /api/v1/tariffs", () => {
    it("returns list of approved regional tariffs", async () => {
      const req = new Request("https://solar.rauell.systems/api/v1/tariffs");
      const res = await getTariffs(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(Array.isArray(json.data)).toBe(true);
      expect(json.data.length).toBeGreaterThan(0);
      expect(json.meta.countries).toContain("KE");
    });

    it("filters tariffs by country", async () => {
      const req = new Request("https://solar.rauell.systems/api/v1/tariffs?country=KE");
      const res = await getTariffs(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      for (const t of json.data) {
        expect(t.countryCode).toBe("KE");
      }
    });

    it("retrieves a single tariff by slug", async () => {
      const req = new Request("https://solar.rauell.systems/api/v1/tariffs?slug=kplc-ci1-tou");
      const res = await getTariffs(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.slug).toBe("kplc-ci1-tou");
      expect(json.data.structure.energyWindows.length).toBeGreaterThan(0);
    });
  });

  describe("GET /api/v1/components", () => {
    it("returns full component catalog", async () => {
      const req = new Request("https://solar.rauell.systems/api/v1/components");
      const res = await getComponents(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.panels).toBeDefined();
      expect(json.data.inverters).toBeDefined();
      expect(json.data.batteries).toBeDefined();
    });

    it("filters components by category", async () => {
      const req = new Request("https://solar.rauell.systems/api/v1/components?category=batteries");
      const res = await getComponents(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(Array.isArray(json.data)).toBe(true);
      expect(json.data.length).toBeGreaterThan(0);
    });
  });

  describe("POST /api/v1/simulate", () => {
    it("runs deterministic dispatch simulation", async () => {
      const body = {
        pv: { dcKwp: 15 },
        inverter: { acKw: 12 },
        battery: { usableKwh: 20, maxChargeKw: 10, maxDischargeKw: 10 },
      };
      const req = new Request("https://solar.rauell.systems/api/v1/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const res = await postSimulate(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.dispatch.solarKwhDay).toBeGreaterThan(0);
      expect(json.data.hours.length).toBe(24);
      expect(json.meta.engine).toBe("safaricharge-preview-ts");
    });
  });

  describe("POST /api/v1/water/pumping", () => {
    it("sizes borehole solar pumping system via public API", async () => {
      const { POST: postPumping } = await import("./water/pumping/route");
      const body = {
        staticWaterLevelM: 40,
        drawdownM: 10,
        dischargeElevationM: 10,
        dailyWaterDemandM3: 25,
        peakSunHours: 5.5,
      };
      const req = new Request("https://solar.rauell.systems/api/v1/water/pumping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const res = await postPumping(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.totalDynamicHeadM).toBeGreaterThan(50);
      expect(json.data.recommendedPvKwp).toBeGreaterThan(0);
      expect(json.data.recommendedTankVolumeM3).toBeGreaterThanOrEqual(25);
    });
  });
});
