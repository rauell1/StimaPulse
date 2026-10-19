import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Full assessment wizard structure", () => {
  it("includes calculation allowance notice in save-scenario-form before calculate button", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/features/workspace/components/save-scenario-form.tsx"),
      "utf-8",
    );

    expect(source).toContain("calculation-allowance-notice");
    expect(source).toContain("1 calculation");
    expect(source).toContain("from your monthly allowance");
    expect(source).toContain("8,760-hour annual simulation");
    expect(source).toContain("primary-button is-large");
    // Ensure allowance notice appears before calculate button
    const noticeIndex = source.indexOf("calculation-allowance-notice");
    const buttonIndex = source.indexOf("Calculate my system");
    expect(noticeIndex).toBeGreaterThan(-1);
    expect(buttonIndex).toBeGreaterThan(noticeIndex);
  });

  it("organizes Step 1 with core power needs upfront and secondary inputs in disclosures", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/features/workspace/components/plan-inputs-step.tsx"),
      "utf-8",
    );

    // Core inputs card exists
    expect(source).toContain("core-power-needs-section");
    expect(source).toContain("Daily electricity use");
    expect(source).toContain("Electricity price");
    expect(source).toContain("Highest power needed");
    expect(source).toContain("Power needed during an outage");
    expect(source).toContain("How long should backup last?");

    // Secondary inputs are enclosed in collapsible details
    expect(source).toContain("More about your electricity use and tariffs");
    expect(source).toContain("Location and sunshine");
    expect(source).toContain("Upload bill or documents (optional)");

    // Ensure core inputs appear before the first collapsible details section
    const coreIndex = source.indexOf("core-power-needs-section");
    const detailsIndex = source.indexOf("<details className=\"calc-section\">");
    expect(coreIndex).toBeGreaterThan(-1);
    expect(detailsIndex).toBeGreaterThan(coreIndex);
  });

  it("organizes Step 2 so recommendation card is hero and equipment changes are in a disclosure", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/features/workspace/components/plan-system-step.tsx"),
      "utf-8",
    );

    expect(source).toContain("<RecommendationCard");
    expect(source).toContain("open={!draft.autoSize}");
    expect(source).toContain("Customize equipment and sizing (optional)");
    expect(source).toContain("Manual sizing and equipment selection");

    // Recommendation card comes before the equipment customization disclosure
    const recIndex = source.indexOf("<RecommendationCard");
    const adjustIndex = source.indexOf("Customize equipment and sizing");
    expect(recIndex).toBeGreaterThan(-1);
    expect(adjustIndex).toBeGreaterThan(recIndex);
  });
});
