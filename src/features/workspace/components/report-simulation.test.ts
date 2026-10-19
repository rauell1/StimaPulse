import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Project, report, and simulation simplification (PR 6)", () => {
  it("ReportSection component supports defaultOpen prop", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/features/workspace/components/report-section.tsx"),
      "utf-8",
    );

    expect(source).toContain("defaultOpen = true");
    expect(source).toContain("open={defaultOpen}");
  });

  it("Report page features headline takeaway, next-step client proposal banner, and collapsed assumptions", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/app/(dashboard)/workspace/projects/[scenarioId]/report/[runId]/page.tsx"),
      "utf-8",
    );

    expect(source).toContain("report-head-summary");
    expect(source).toContain("report-next-step-card");
    expect(source).toContain("Next step: Prepare client delivery");
    expect(source).toContain("Open client proposal");
    expect(source).toContain("defaultOpen={false}");
  });

  it("Simulation cockpit folds equipment selection and includes a takeaway banner", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/features/workspace/components/simulation-cockpit.tsx"),
      "utf-8",
    );

    expect(source).toContain("Change equipment selection (optional)");
    expect(source).toContain("sim-takeaway-banner");
    expect(source).toContain("Simulation takeaway:");
  });
});
