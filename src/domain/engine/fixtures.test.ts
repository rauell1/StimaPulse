import { describe, expect, it } from "vitest";
import { runPreview } from "./index";
import { allFixtures, baseFixture } from "./fixtures";
import { CONSERVATION_TOLERANCE_FRAC } from "./dispatch";

/**
 * Fixture suite F1-F12 with per-output tolerances:
 * - conservation residual: < 0.1% of throughput (engine invariant)
 * - energy flows: exact structural assertions per fixture
 * - SOC: fraction bounds [0,1] and reserve floor − 1e-9
 * - determinism: byte-identical outputs excluding metadata.createdAt
 */

describe("engine invariants across all fixtures", () => {
  for (const fixture of allFixtures()) {
    describe(`${fixture.id} ${fixture.name}`, () => {
      const result = runPreview(fixture.inputs);

      it("conserves energy within tolerance", () => {
        const throughput =
          result.dispatch.solarKwhDay +
          result.dispatch.gridImportKwhDay +
          result.dispatch.generatorKwhDay +
          result.dispatch.batteryThroughputKwhDay;
        expect(Math.abs(result.dispatch.conservationResidualKwh)).toBeLessThan(
          CONSERVATION_TOLERANCE_FRAC * Math.max(throughput, 1),
        );
      });

      it("keeps SOC within [0, 1] and above reserve when grid-backed", () => {
        for (const h of result.hours) {
          expect(h.socFrac).toBeGreaterThanOrEqual(-1e-9);
          expect(h.socFrac).toBeLessThanOrEqual(1 + 1e-9);
        }
        if (fixture.inputs.battery.usableKwh > 0) {
          expect(result.dispatch.minSocFrac).toBeGreaterThanOrEqual(
            fixture.inputs.battery.reserveFrac - 1e-9,
          );
        }
      });

      it("is deterministic for identical inputs", () => {
        const again = runPreview(fixture.inputs);
        const strip = (r: typeof result) => ({ ...r, metadata: { ...r.metadata, createdAt: "" } });
        expect(strip(again)).toEqual(strip(result));
      });

      it("threads battery state between hours (single state path)", () => {
        // SOC in hour h must follow from hour h-1 plus this hour's flow.
        const eta = Math.sqrt(fixture.inputs.battery.roundTripEffFrac);
        const cap = fixture.inputs.battery.usableKwh;
        if (cap === 0) return;
        const flow = (kw: number) => (kw >= 0 ? kw * eta : kw / eta);
        // The opening charge is the charge before hour 0's flow.
        const opening = result.hours[0].socFrac * cap - flow(result.hours[0].batteryKw);
        let stored = opening;
        for (const h of result.hours) {
          stored += flow(h.batteryKw);
          expect(h.socFrac * cap).toBeCloseTo(stored, 6);
        }
        // The representative day repeats: it closes at the charge it opened with.
        expect(stored).toBeCloseTo(opening, 6);
      });
    });
  }
});

describe("F1 Nairobi residential", () => {
  const result = runPreview(allFixtures()[0].inputs);
  it("charges the battery from midday surplus and discharges into the evening peak", () => {
    const socNoon = result.hours[13].socFrac;
    const socMorning = result.hours[7].socFrac;
    const socLateEvening = result.hours[22].socFrac;
    expect(socNoon).toBeGreaterThan(socMorning); // rose during surplus
    expect(socLateEvening).toBeLessThan(socNoon); // fell across the peak
    const peakDischarge = result.hours
      .filter((h) => h.hour >= 18 && h.hour < 22)
      .reduce((a, h) => a + Math.max(0, -h.batteryKw), 0);
    expect(peakDischarge).toBeGreaterThan(0);
  });
});

describe("F2 commercial evening peak", () => {
  const result = runPreview(allFixtures()[1].inputs);
  it("does not strand the evening peak: battery covers part of the top-tier hours", () => {
    const peakHours = result.hours.filter((h) => h.priceMinorPerKwh === 3500);
    const peakBattery = peakHours.reduce((a, h) => a + Math.max(0, -h.batteryKw), 0);
    expect(peakBattery).toBeGreaterThan(0);
    // Hold-for-peak: cheap-hour discharge must not have emptied storage
    // before hour 18 while peak deficits remained.
    expect(result.hours[17].socFrac).toBeGreaterThan(result.dispatch.minSocFrac);
  });
});

describe("F3 EV hub", () => {
  const fixture = allFixtures()[2];
  const result = runPreview(fixture.inputs);
  it("serves all EV energy and does not shove evening sessions into solar hours", () => {
    expect(result.dispatch.evUnservedKwhDay).toBeCloseTo(0, 6);
    expect(result.dispatch.evKwhDay).toBeCloseTo(35 + 30 + 40 + 25, 6);
    const eveningEv = result.hours
      .filter((h) => h.hour >= 18 || h.hour < 4)
      .reduce((a, h) => a + h.evKw, 0);
    expect(eveningEv).toBeGreaterThanOrEqual(40 + 25 - 1e-6); // non-flexible stays in the evening
  });
  it("shifts flexible sessions toward solar surplus hours", () => {
    const daytimeEv = result.hours
      .filter((h) => h.hour >= 9 && h.hour < 16)
      .reduce((a, h) => a + h.evKw, 0);
    expect(daytimeEv).toBeCloseTo(35 + 30, 6);
  });
});

describe("F4 evening outage", () => {
  const result = runPreview(allFixtures()[3].inputs);
  it("imports nothing during the outage and serves demand from battery/generator", () => {
    for (const h of result.hours.filter((x) => [18, 19, 20, 21].includes(x.hour))) {
      expect(h.gridImportKw).toBe(0);
      expect(h.gridExportKw).toBe(0);
      expect(h.unservedKw).toBeCloseTo(0, 6);
    }
  });
});

describe("F5 off-grid", () => {
  const result = runPreview(allFixtures()[4].inputs);
  it("never touches the grid and uses the generator for residual deficits", () => {
    expect(result.dispatch.gridImportKwhDay).toBe(0);
    expect(result.dispatch.gridExportKwhDay).toBe(0);
    expect(result.dispatch.unservedKwhDay).toBeCloseTo(0, 6);
  });
});

describe("F6 zero battery", () => {
  const result = runPreview(allFixtures()[5].inputs);
  it("degenerates cleanly: no battery flow, imports cover deficits exactly", () => {
    for (const h of result.hours) {
      expect(h.batteryKw).toBe(0);
      const deficit = Math.max(0, h.loadKw + h.evKw - h.solarAcKw);
      expect(h.gridImportKw).toBeCloseTo(deficit, 9);
    }
  });
});

describe("F7 zero PV", () => {
  const result = runPreview(allFixtures()[6].inputs);
  it("produces no solar and no export; all demand is grid-served", () => {
    expect(result.dispatch.solarKwhDay).toBe(0);
    expect(result.dispatch.gridExportKwhDay).toBe(0);
    expect(result.dispatch.gridImportKwhDay).toBeCloseTo(
      result.dispatch.loadKwhDay,
      3,
    );
  });
});

describe("F8 reserve boundary", () => {
  const fixture = allFixtures()[7];
  const result = runPreview(fixture.inputs);
  it("never discharges below the 40% reserve, even during the outage", () => {
    expect(result.dispatch.minSocFrac).toBeGreaterThanOrEqual(0.4 - 1e-9);
  });
});

describe("F9 inverter clipping", () => {
  const result = runPreview(allFixtures()[8].inputs);
  it("clips at the AC limit and reports the loss with a warning", () => {
    for (const h of result.hours) {
      expect(h.solarAcKw).toBeLessThanOrEqual(5 + 1e-9);
    }
    expect(result.dispatch.clippedKwhDay).toBeGreaterThan(0);
    expect(result.warnings.some((w) => w.code === "inverter-clipping")).toBe(true);
  });
});

describe("F10 high-temperature derating", () => {
  it("produces less energy at 42°C than the identical system at 24°C", () => {
    const hot = runPreview(allFixtures()[9].inputs);
    const cool = runPreview(baseFixture());
    expect(hot.dispatch.solarKwhDay).toBeLessThan(cool.dispatch.solarKwhDay);
    // Derating magnitude sanity: within 2-15% for an 18°C ambient delta.
    const ratio = hot.dispatch.solarKwhDay / cool.dispatch.solarKwhDay;
    expect(ratio).toBeGreaterThan(0.85);
    expect(ratio).toBeLessThan(0.98);
  });
});

describe("F11 export disabled", () => {
  const result = runPreview(allFixtures()[10].inputs);
  it("exports nothing and reports curtailment instead", () => {
    expect(result.dispatch.gridExportKwhDay).toBe(0);
    expect(result.dispatch.curtailedKwhDay).toBeGreaterThan(0);
    expect(result.warnings.some((w) => w.code === "curtailment-no-export")).toBe(true);
  });
});

describe("F12 Lagos NGN", () => {
  const result = runPreview(allFixtures()[11].inputs);
  it("carries the input currency through every money output", () => {
    expect(result.financial.currency).toBe("NGN");
    expect(result.financial.baselineCostDayMinor).toBeGreaterThan(0);
  });
  it("proves the engine contains no Kenya constants: money scales with the NGN tariff", () => {
    const cheaper = structuredClone(allFixtures()[11].inputs);
    cheaper.tariff.windows[0].pricePerKwhMinor = 11_250; // half price
    const half = runPreview(cheaper);
    expect(half.financial.baselineCostDayMinor).toBeCloseTo(
      result.financial.baselineCostDayMinor / 2,
      -1,
    );
  });
});
