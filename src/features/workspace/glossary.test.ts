import { describe, expect, it } from "vitest";
import {
  GLOSSARY,
  LEVELS,
  getGlossaryHint,
  getGlossaryTerm,
  getLevelInfo,
  LEVEL_3_STEP_BACK,
  SIMULATION_HEADER,
} from "./glossary";

describe("glossary module", () => {
  it("defines the three canonical depth levels with correct user-facing names", () => {
    expect(LEVELS[1].name).toBe("Quick estimate");
    expect(LEVELS[2].name).toBe("Quick quote");
    expect(LEVELS[3].name).toBe("Full assessment");
  });

  it("marks levels 1 and 2 as unsaved estimates without allowance usage", () => {
    expect(LEVELS[1].saved).toBe(false);
    expect(LEVELS[1].usesMonthlyAllowance).toBe(false);
    expect(LEVELS[2].saved).toBe(false);
    expect(LEVELS[2].usesMonthlyAllowance).toBe(false);

    expect(LEVELS[1].note).toContain("Estimate only. Not saved and not a final price.");
    expect(LEVELS[2].note).toContain("Estimate only. Not saved and not a final price.");
  });

  it("marks level 3 as saved, versioned, and using the monthly calculation allowance", () => {
    expect(LEVELS[3].saved).toBe(true);
    expect(LEVELS[3].usesMonthlyAllowance).toBe(true);
    expect(LEVELS[3].note).toContain("Calculated hour by hour for your site. Saved and versioned.");
  });

  it("differentiates between estimated and calculated payback labels", () => {
    expect(LEVELS[1].paybackLabel).toBe("Estimated payback");
    expect(LEVELS[2].paybackLabel).toBe("Estimated payback");
    expect(LEVELS[3].paybackLabel).toBe("Calculated payback");
  });

  it("provides step up and step back transitions", () => {
    expect(LEVELS[1].nextStepLabel).toBe("See the full quote");
    expect(LEVELS[2].nextStepLabel).toBe("Continue to full assessment");
    expect(LEVEL_3_STEP_BACK.prompt).toContain("Try the Quick estimate");
    expect(LEVEL_3_STEP_BACK.href).toBe("/workspace#quick-estimate");
  });

  it("provides simulator headers linking simulation to full assessment", () => {
    expect(SIMULATION_HEADER.title).toBe("Simulation: test a change without saving. Part of the full assessment.");
    expect(SIMULATION_HEADER.buttonLabel).toBe("Try an idea");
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
