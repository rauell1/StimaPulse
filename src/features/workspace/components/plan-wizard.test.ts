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

    // Core inputs card exists and uses form styling
    expect(source).toContain("core-power-needs-section");
    expect(source).toContain("core-power-needs-grid ws-form");
    expect(source).toContain("Daily electricity use");
    expect(source).toContain("Electricity price");
    expect(source).toContain("Highest power needed");
    expect(source).toContain("Power needed during an outage");
    expect(source).toContain("How long should backup last?");

    // One section shows at a time behind tabs, in the order the sections appear
    expect(source).toContain('sections={["Key power needs", "Electricity and tariffs", "Location and sunshine", "Bill and documents"]}');
    for (const index of [0, 1, 2, 3]) expect(source).toContain(`data-section="${index}"`);

    // Secondary inputs are organized into two columns: left for tariffs, right for location and upload
    expect(source).toContain("assessment-section-grid");
    const gridIndex = source.indexOf("assessment-section-grid");
    const tariffsIndex = source.indexOf("More about your electricity use and tariffs");
    const locationIndex = source.indexOf("Location and sunshine", gridIndex);
    const uploadIndex = source.indexOf("Upload bill or documents (optional)");

    expect(gridIndex).toBeGreaterThan(-1);
    expect(tariffsIndex).toBeGreaterThan(gridIndex);
    expect(locationIndex).toBeGreaterThan(tariffsIndex);
    expect(uploadIndex).toBeGreaterThan(locationIndex);

    // Verify both location and upload share the second column
    const secondColMarker = "<div className=\"assessment-section-column\">";
    const firstColPos = source.indexOf(secondColMarker, gridIndex);
    const secondColPos = source.indexOf(secondColMarker, firstColPos + secondColMarker.length);
    expect(firstColPos).toBeGreaterThan(-1);
    expect(secondColPos).toBeGreaterThan(-1);
    expect(tariffsIndex).toBeGreaterThan(firstColPos);
    expect(tariffsIndex).toBeLessThan(secondColPos);
    expect(locationIndex).toBeGreaterThan(secondColPos);
    expect(uploadIndex).toBeGreaterThan(secondColPos);

    // Ensure core inputs appear before the first collapsible details section
    const coreIndex = source.indexOf("core-power-needs-section");
    const detailsIndex = source.indexOf("<details className=\"calc-section\" data-section=\"1\">");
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

    // Verify workspace CSS rules ensure full-width layout for equipment and workbook sizing
    const css = fs.readFileSync(
      path.join(process.cwd(), "src/app/(dashboard)/workspace/workspace.css"),
      "utf-8",
    );
    expect(css).toContain(".engineering-details .ws-form > details.engineering-details");
    expect(css).toContain(".equipment-selection-block");
    expect(css).toContain("grid-column: 1 / -1");
  });
});
