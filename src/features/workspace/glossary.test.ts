import { describe, expect, it } from "vitest";
import {
  GLOSSARY,
  LEVELS,
  getGlossaryHint,
  getGlossaryTerm,
  getLevelInfo,
  LEVEL_3_STEP_BACK,
} from "./glossary";

describe("glossary module", () => {
  it("defines the three canonical depth levels with correct user-facing names", () => {
    expect(LEVELS[1].name).toBe("Quick estimate");
    expect(LEVELS[2].name).toBe("Quick quote");
    expect(LEVELS[3].name).toBe("Full assessment");
  });

  it("gives each level its own note so users can tell how far to trust a number", () => {
    expect(LEVELS[1].note).toContain("Ballpark only. Not saved and not a final price.");
    expect(LEVELS[2].note).toContain("Equipment-level estimate. Not saved and not a final price.");
    expect(LEVELS[3].note).toContain("Calculated hour by hour for your site. Saved and versioned.");
    expect(new Set([LEVELS[1].note, LEVELS[2].note, LEVELS[3].note]).size).toBe(3);
  });

  it("names the next level in each step up label", () => {
    expect(LEVELS[1].nextStepLabel).toBe(`Open the ${LEVELS[2].name}`);
    expect(LEVELS[2].nextStepLabel).toBe(`Continue to ${LEVELS[3].name.toLowerCase()}`);
    expect(LEVELS[3].nextStepLabel).toBeUndefined();
  });

  it("links the full assessment screens back to the Quick estimate", () => {
    expect(`${LEVEL_3_STEP_BACK.lead} ${LEVEL_3_STEP_BACK.linkLabel}`).toBe("Need a quick number first? Try the Quick estimate");
    expect(LEVEL_3_STEP_BACK.href).toBe("/workspace#quick-estimate");
  });

  it("provides required technical terms and hints", () => {
    const requiredKeys = [
      "kwp",
      "dcAcRatio",
      "depthOfDischarge",
      "specificYield",
      "irr",
      "mppt",
      "voc",
      "spd",
      "ats",
      "bdu",
      "kwhVsKw",
      "tariff",
      "export",
    ] as const;

    for (const key of requiredKeys) {
      expect(GLOSSARY[key]).toBeDefined();
      expect(getGlossaryHint(key).length).toBeGreaterThan(0);
      expect(getGlossaryTerm(key).explanation.length).toBeGreaterThan(0);
    }

    expect(getGlossaryHint("kwp")).toBe("solar panel capacity");
    expect(getGlossaryHint("specificYield")).toContain("4.3 in Kenya");
    expect(getGlossaryHint("depthOfDischarge")).toContain("90% for lithium");
  });

  it("returns level info through helper", () => {
    expect(getLevelInfo(1)).toEqual(LEVELS[1]);
    expect(getLevelInfo(2)).toEqual(LEVELS[2]);
    expect(getLevelInfo(3)).toEqual(LEVELS[3]);
  });
});
