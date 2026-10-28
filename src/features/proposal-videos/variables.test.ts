import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runAuthoritativeServer } from "@/domain/engine";
import { baseFixture } from "@/domain/engine/fixtures";
import { DEFAULT_SIZING_REQUEST, sizeSystem } from "@/domain/sizing";
import type { RunRecord } from "@/features/workspace/run-queries";
import { buildProposalVideoVariables, proposalReference, videoReadiness } from "./variables";

const TEMPLATE = join(process.cwd(), "services", "video-templates", "proposal-v1");

function savedRun(): RunRecord {
  const inputs = baseFixture();
  const outputs = runAuthoritativeServer(inputs);
  return {
    id: "11111111-1111-4111-8111-111111111111", scenarioId: "22222222-2222-4222-8222-222222222222", scenarioName: "Option A",
    siteName: "Thika Road", countryCode: "KE", timezone: "Africa/Nairobi", organizationName: "Rauell Systems", assumptionVersion: 1,
    regionalDataVersions: {}, engineName: "engine", engineVersion: "1", schemaVersion: inputs.schemaVersion, authority: "authoritative",
    status: "succeeded", inputs, outputs, requestedBy: "fixture", createdAt: new Date("2026-10-20T21:30:00Z"),
    completedAt: new Date("2026-10-20T21:31:00Z"), aiAnalysis: null,
  };
}
const people = { customerName: "Amani Hardware Ltd", senderName: "Wanjiku Mwangi", senderContact: "sales@example.test" };

describe("proposal video variables", () => {
  it("fills exactly the inputs the template declares", () => {
    const declared = (JSON.parse(readFileSync(join(TEMPLATE, "src", "variables.json"), "utf8")) as { id: string }[]).map((v) => v.id);
    const sent = Object.keys(buildProposalVideoVariables(savedRun(), people));
    // sampleLabel is for demo renders only and is never sent for a real proposal.
    expect(sent.sort()).toEqual(declared.filter((id) => id !== "sampleLabel").sort());
  });

  it("uses the saved run's figures in whole currency units", () => {
    const run = savedRun();
    const outputs = run.outputs!;
    const variables = buildProposalVideoVariables(run, people);
    expect(variables.currency).toBe(run.inputs.site.currency);
    expect(variables.upfrontCost).toBe(Math.round(run.inputs.financial.capexMinor / 100));
    expect(variables.year1Savings).toBe(Math.round(outputs.financial.savingsYear1Minor / 100));
    expect(variables.monthlyKwh).toBe(Math.round(outputs.dispatch.loadKwhDay * 365 / 12));
    expect(variables.monthlyBill).toBe(Math.round(outputs.financial.baselineCostDayMinor * 365 / 12 / 100));
    expect(variables.tariffSource).toBe(run.inputs.tariff.source);
    expect(variables.proposalRef).toBe("SP-11111111");
  });

  it("dates the video in the site's time zone", () => {
    // 21:31 UTC on 20 Oct is 00:31 on 21 Oct in Nairobi.
    expect(buildProposalVideoVariables(savedRun(), people).runDate).toBe("21 Oct 2026");
  });

  it("names the customer when the project has one, otherwise the site", () => {
    const run = savedRun();
    expect(buildProposalVideoVariables(run, people)).toMatchObject({ customerName: "Amani Hardware Ltd", siteName: "Thika Road" });
    expect(buildProposalVideoVariables(run, { ...people, customerName: null })).toMatchObject({ customerName: "Thika Road", siteName: "Option A" });
  });

  it("says when the cost is not recovered instead of showing zero years", () => {
    const run = savedRun();
    run.outputs!.financial.simplePaybackYears = null;
    const variables = buildProposalVideoVariables(run, people);
    expect(variables.paybackText).toBe(`More than ${run.inputs.financial.analysisYears} years`);
    expect(buildProposalVideoVariables(savedRun(), people).paybackText).toBe("");
  });

  it("shows the panel count only when the run has an equipment selection", () => {
    const run = savedRun();
    expect(buildProposalVideoVariables(run, people).panelCount).toBe(run.inputs.engineeringSizing?.pv.panelCount ?? 0);
    run.inputs.engineeringSizing = sizeSystem(DEFAULT_SIZING_REQUEST);
    expect(buildProposalVideoVariables(run, people).panelCount).toBe(run.inputs.engineeringSizing.pv.panelCount);
  });

  it("shortens long names so they fit the frame", () => {
    const variables = buildProposalVideoVariables(savedRun(), { ...people, customerName: "A".repeat(120) });
    expect(variables.customerName).toHaveLength(60);
    expect(variables.customerName.endsWith("…")).toBe(true);
  });

  it("only makes videos from final, priced results", () => {
    expect(videoReadiness(savedRun())).toEqual({ ready: true });
    expect(videoReadiness({ ...savedRun(), status: "running" }).ready).toBe(false);
    expect(videoReadiness({ ...savedRun(), authority: "preview" })).toMatchObject({ ready: false, reason: expect.stringContaining("Quick estimates") });
    const unpriced = savedRun();
    unpriced.outputs!.financial.baselineCostDayMinor = 0;
    expect(videoReadiness(unpriced)).toMatchObject({ ready: false, reason: expect.stringContaining("electricity prices") });
  });

  it("keeps a stable short reference", () => {
    expect(proposalReference("abcdef12-3456-4789-8abc-def012345678")).toBe("SP-ABCDEF12");
  });

  it("ships template archives that match their sources", () => {
    expect(() => execFileSync(process.execPath, [join(TEMPLATE, "build.mjs"), "--check"], { stdio: "pipe" })).not.toThrow();
  });
});
