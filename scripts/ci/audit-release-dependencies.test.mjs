import { test } from "node:test";
import assert from "node:assert/strict";
import { audit, validateAuditReport, validateToolingException } from "./audit-release-dependencies.mjs";

const advisory = "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm";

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

function knownToolingReport() {
  return report({
    braces: { severity: "high", via: [{ url: advisory }] },
    micromatch: { severity: "high", via: ["braces"] },
    "fast-glob": { severity: "high", via: ["micromatch"] },
    "@next/eslint-plugin-next": { severity: "high", via: ["fast-glob"] },
    "eslint-config-next": { severity: "high", via: ["@next/eslint-plugin-next"] },
  });
}

test("rejects JSON-formatted npm operational errors", () => {
  const errorReport = { message: "audit endpoint returned an error", error: { summary: "unavailable" } };
  assert.throws(() => validateAuditReport(errorReport, 1), /error report/);
  assert.throws(() => audit(false, () => ({ status: 1, signal: null, stdout: JSON.stringify(errorReport), stderr: "" })), /error report/);
});

test("requires npm exit status to agree with the vulnerability totals", () => {
  assert.throws(() => validateAuditReport(report(), 1), /inconsistently/);
  assert.throws(() => validateAuditReport(knownToolingReport(), 0), /inconsistently/);
});

test("accepts only the complete known lint-tooling advisory chain", () => {
  assert.equal(validateToolingException(knownToolingReport(), Date.parse("2026-10-06T00:00:00Z")), true);
  const additionalAdvisory = knownToolingReport();
  additionalAdvisory.vulnerabilities.micromatch.via.push({ url: "https://example.test/new-advisory" });
  assert.throws(() => validateToolingException(additionalAdvisory), /not exclusively caused/);
  const missingLink = knownToolingReport();
  delete missingLink.vulnerabilities["fast-glob"];
  assert.throws(() => validateToolingException(missingLink), /expected fast-glob/);
});

test("expires the temporary tooling exception", () => {
  assert.throws(
    () => validateToolingException(knownToolingReport(), Date.parse("2026-12-01T00:00:00Z")),
    /expired/,
  );
});
