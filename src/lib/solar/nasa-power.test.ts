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
    },
  },
};

describe("parseClimatologyResponse", () => {
  it("extracts annual peak sun hours and monthly values", () => {
    const result = parseClimatologyResponse(VALID_PAYLOAD);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.peakSunHours).toBe(5.55);
      expect(Object.keys(result.monthly)).toHaveLength(12);
      expect(result.monthly.JAN).toBe(6.1);
      expect(result.datasetVersion).toContain("ALLSKY_SFC_SW_DWN");
    }
  });

  it("rejects payloads without the parameter", () => {
    expect(parseClimatologyResponse({}).ok).toBe(false);
    expect(parseClimatologyResponse(null).ok).toBe(false);
    expect(
      parseClimatologyResponse({ properties: { parameter: {} } }).ok,
    ).toBe(false);
  });

  it("rejects NASA fill values and non-physical numbers", () => {
    const fill = structuredClone(VALID_PAYLOAD);
    fill.properties.parameter.ALLSKY_SFC_SW_DWN.ANN = -999;
    expect(parseClimatologyResponse(fill).ok).toBe(false);

    const huge = structuredClone(VALID_PAYLOAD);
    huge.properties.parameter.ALLSKY_SFC_SW_DWN.ANN = 99;
    expect(parseClimatologyResponse(huge).ok).toBe(false);
  });

  it("drops negative monthly fill values but keeps the annual figure", () => {
    const partial = structuredClone(VALID_PAYLOAD);
    partial.properties.parameter.ALLSKY_SFC_SW_DWN.JUN = -999;
    const result = parseClimatologyResponse(partial);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.monthly.JUN).toBeUndefined();
      expect(Object.keys(result.monthly)).toHaveLength(11);
    }
  });
});
