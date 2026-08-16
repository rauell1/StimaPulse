import { describe, expect, it } from "vitest";
import {
  actionabilityRank,
  compareActionability,
  nextStepFor,
  type ScenarioNextStep,
} from "./next-step";

describe("nextStepFor", () => {
  it("returns continue-assessment when the scenario has no finished run", () => {
    expect(nextStepFor({ id: "scenario-1", latestRun: null })).toEqual({
      kind: "continue-assessment",
      label: "Continue assessment",
      href: "/workspace/projects/scenario-1/assessment",
    });
  });

  it("returns continue-assessment when the run produced no outputs", () => {
    expect(
      nextStepFor({
        id: "scenario-1",
        latestRun: { id: "run-1", hasOutputs: false },
      }),
    ).toEqual({
      kind: "continue-assessment",
      label: "Continue assessment",
      href: "/workspace/projects/scenario-1/assessment",
    });
  });

  it("returns review-recommendation with the proposal link when outputs exist", () => {
    expect(
      nextStepFor({
        id: "scenario-1",
        latestRun: { id: "run-1", hasOutputs: true },
      }),
    ).toEqual({
      kind: "review-recommendation",
      label: "Review recommendation",
      href: "/workspace/projects/scenario-1#recommendation",
      proposal: {
        label: "Open proposal",
        href: "/workspace/projects/scenario-1/proposal/run-1",
      },
    });
  });

  it("returns calculation-in-progress when an authoritative run is in flight, even with outputs", () => {
    expect(
      nextStepFor({
        id: "scenario-1",
        latestRun: { id: "run-1", hasOutputs: true },
        hasInFlightRun: true,
      }),
    ).toEqual({
      kind: "calculation-in-progress",
      label: "Calculation in progress",
      href: "/workspace/projects/scenario-1",
    });
  });

  it("returns calculation-in-progress over continue-assessment when nothing has finished yet", () => {
    expect(
      nextStepFor({
        id: "scenario-1",
        latestRun: null,
        hasInFlightRun: true,
      }),
    ).toEqual({
      kind: "calculation-in-progress",
      label: "Calculation in progress",
      href: "/workspace/projects/scenario-1",
    });
  });
});

describe("actionabilityRank", () => {
  const step = (kind: ScenarioNextStep["kind"]): ScenarioNextStep =>
    kind === "continue-assessment"
      ? { kind, label: "Continue assessment", href: "/x" }
      : kind === "review-recommendation"
        ? { kind, label: "Review recommendation", href: "/x", proposal: { label: "Open proposal", href: "/x" } }
        : { kind, label: "Calculation in progress", href: "/x" };

  it("ranks unfinished assessment work above a ready recommendation", () => {
    expect(actionabilityRank(step("continue-assessment"))).toBeGreaterThan(
      actionabilityRank(step("review-recommendation")),
    );
  });

  it("ranks an in-flight calculation above unfinished work", () => {
    expect(
      actionabilityRank(step("calculation-in-progress")),
    ).toBeGreaterThan(actionabilityRank(step("continue-assessment")));
  });
});

describe("compareActionability", () => {
  const candidate = (kind: ScenarioNextStep["kind"], lastActiveAt: number) => {
    const step: ScenarioNextStep =
      kind === "continue-assessment"
        ? { kind, label: "Continue assessment", href: "/x" }
        : kind === "review-recommendation"
          ? { kind, label: "Review recommendation", href: "/x", proposal: { label: "Open proposal", href: "/x" } }
          : { kind, label: "Calculation in progress", href: "/x" };
    return { step, lastActiveAt };
  };

  it("prefers an unfinished assessment over a newer ready recommendation", () => {
    const unfinished = candidate("continue-assessment", 100);
    const ready = candidate("review-recommendation", 200);
    expect([unfinished, ready].sort(compareActionability)[0]).toBe(unfinished);
  });

  it("breaks ties by most recent activity", () => {
    const older = candidate("review-recommendation", 100);
    const newer = candidate("review-recommendation", 200);
    expect([older, newer].sort(compareActionability)[0]).toBe(newer);
  });
});
