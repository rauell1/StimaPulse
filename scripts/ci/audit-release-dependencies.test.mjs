import { test } from "node:test";
import assert from "node:assert/strict";
import { audit, blockingFindings, validateAuditReport } from "./audit-release-dependencies.mjs";

function report(vulnerabilities = {}) {
  const values = Object.values(vulnerabilities);
  return {
    auditReportVersion: 2,
    vulnerabilities,
    metadata: { vulnerabilities: {
      info: 0, low: 0, moderate: 0,
      high: values.filter(value => value.severity === "high").length,
      critical: values.filter(value => value.severity === "critical").length,
      total: values.length,
    } },
  };
}

function toolingReport() {
  return report({
    braces: { severity: "high", via: [{ url: "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm" }] },
    micromatch: { severity: "high", via: ["braces"] },
    "left-pad": { severity: "moderate", via: [{ url: "https://example.test/moderate" }] },
  });
}

test("rejects JSON-formatted npm operational errors", () => {
  const errorReport = { message: "audit endpoint returned an error", error: { summary: "unavailable" } };
  assert.throws(() => validateAuditReport(errorReport, 1), /error report/);
  assert.throws(() => audit(false, () => ({ status: 1, signal: null, stdout: JSON.stringify(errorReport), stderr: "" })), /error report/);
});

test("requires npm exit status to agree with the vulnerability totals", () => {
  assert.throws(() => validateAuditReport(report(), 1), /inconsistently/);
  assert.throws(() => validateAuditReport(toolingReport(), 0), /inconsistently/);
});

test("reports every high or critical finding, including development-only ones", () => {
  assert.deepEqual(blockingFindings(toolingReport()), ["braces", "micromatch"]);
  assert.deepEqual(blockingFindings(report()), []);
});
