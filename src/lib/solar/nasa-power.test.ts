import { describe, expect, it } from "vitest";
import { parseClimatologyResponse } from "./nasa-power";

const VALID_PAYLOAD = {
  properties: {
    parameter: {
      ALLSKY_SFC_SW_DWN: {
        JAN: 6.1, FEB: 6.3, MAR: 6.0, APR: 5.4, MAY: 5.0, JUN: 4.8,
        JUL: 4.7, AUG: 5.1, SEP: 5.8, OCT: 5.9, NOV: 5.6, DEC: 5.9,
        ANN: 5.55,
      },
      T2M: {
        JAN: 24.1, FEB: 24.5, MAR: 24.6, APR: 24.2, MAY: 23.6, JUN: 22.9,
        JUL: 22.1, AUG: 22.4, SEP: 23.8, OCT: 24.6, NOV: 24.1, DEC: 24.0,
        ANN: 23.7,
      },
    },
  },
};

describe("parseClimatologyResponse", () => {
  it("extracts the annual figure and the full measured seasonal profile", () => {
    const result = parseClimatologyResponse(VALID_PAYLOAD);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.peakSunHours).toBe(5.55);
      expect(result.monthlyPeakSunHours).toHaveLength(12);
      expect(result.monthlyPeakSunHours[0]).toBe(6.1);
      expect(result.monthlyPeakSunHours[5]).toBe(4.8);
      expect(result.monthlyAmbientTempC).toHaveLength(12);
      expect(result.monthlyAmbientTempC[0]).toBe(24.1);
      expect(result.datasetVersion).toContain("ALLSKY_SFC_SW_DWN");
      expect(result.datasetVersion).toContain("T2M");
    }
  });

  it("rejects payloads missing either parameter", () => {
    expect(parseClimatologyResponse({}).ok).toBe(false);
    expect(parseClimatologyResponse(null).ok).toBe(false);
    expect(
      parseClimatologyResponse({ properties: { parameter: {} } }).ok,
    ).toBe(false);
    const noTemp = structuredClone(VALID_PAYLOAD);
    delete (noTemp.properties.parameter as Record<string, unknown>).T2M;
    expect(parseClimatologyResponse(noTemp).ok).toBe(false);
  });

  it("rejects NASA fill values and non-physical numbers", () => {
    const fill = structuredClone(VALID_PAYLOAD);
    fill.properties.parameter.ALLSKY_SFC_SW_DWN.ANN = -999;
    expect(parseClimatologyResponse(fill).ok).toBe(false);

    const huge = structuredClone(VALID_PAYLOAD);
    huge.properties.parameter.ALLSKY_SFC_SW_DWN.ANN = 99;
    expect(parseClimatologyResponse(huge).ok).toBe(false);
  });

  it("rejects an incomplete profile: one missing month makes it unusable", () => {
    const partial = structuredClone(VALID_PAYLOAD);
    partial.properties.parameter.ALLSKY_SFC_SW_DWN.JUN = -999;
    const result = parseClimatologyResponse(partial);
    expect(result.ok).toBe(false);
  });
});
