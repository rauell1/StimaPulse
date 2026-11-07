import { describe, expect, it } from "vitest";
import { JOURNEY_STAGES, journeyHrefs, journeyPosition } from "./journey";

describe("project journey", () => {
  it("names the same five stages everywhere", () => {
    expect(JOURNEY_STAGES.map(stage => stage.label)).toEqual(["Design", "Details", "Results", "Proposal", "Quotes"]);
  });

  it("asks a designed option to calculate its results on the project page", () => {
    const position = journeyPosition({ id: "s1", latestRun: null });
    expect(position.current).toBe("results");
    expect(position.states).toMatchObject({ design: "done", details: "optional", results: "current" });
    expect(position.next).toEqual({ label: "Calculate the results", href: "/workspace/projects/s1#calculate" });
  });

  it("follows a running calculation instead of offering another", () => {
    const position = journeyPosition({ id: "s1", latestRun: null, hasInFlightRun: true });
    expect(position.status).toBe("Calculating the results");
    expect(position.next?.href).toBe("/workspace/projects/s1");
  });

  it("moves on to the proposal once results are ready", () => {
    const position = journeyPosition({ id: "s1", latestRun: { id: "r1", hasOutputs: true } });
    expect(position.current).toBe("proposal");
    expect(position.states.results).toBe("done");
    expect(position.next).toEqual({ label: "Open the proposal", href: "/workspace/projects/s1/proposal/r1" });
  });

  it("links every stage, with the proposal waiting for results", () => {
    expect(journeyHrefs("s1", null)).toMatchObject({ design: "/workspace/studio?scenario=s1", details: "/workspace/projects/s1/assessment", proposal: null });
    expect(journeyHrefs("s1", "r1").results).toBe("/workspace/projects/s1/report/r1");
  });
});
