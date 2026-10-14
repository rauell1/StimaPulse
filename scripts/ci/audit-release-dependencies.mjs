import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const TOOLING_EXCEPTION_ADVISORY_URL = "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm";

const TOOLING_EXCEPTION = {
  advisory: TOOLING_EXCEPTION_ADVISORY_URL,
  packages: new Set([
    "braces",
    "micromatch",
    "fast-glob",
    "@next/eslint-plugin-next",
    "eslint-config-next",
  ]),
  expiresAt: Date.parse("2026-11-30T23:59:59Z"),
  chain: new Map([
    ["braces", [TOOLING_EXCEPTION_ADVISORY_URL]],
    ["micromatch", ["braces"]],
    ["fast-glob", ["micromatch"]],
    ["@next/eslint-plugin-next", ["fast-glob"]],
    ["eslint-config-next", ["@next/eslint-plugin-next"]],
  ]),
};

function fail(message) {
  throw new Error(message);
}

export function validateAuditReport(report, status) {
  if (!report || typeof report !== "object" || report.error || report.message) fail("npm audit returned an error report");
  if (report.auditReportVersion !== 2 || !report.vulnerabilities || typeof report.vulnerabilities !== "object") {
    fail("npm audit returned an unsupported report shape");
  }
  const counts = report.metadata?.vulnerabilities;
  if (!counts || ![counts.high, counts.critical, counts.total].every(Number.isSafeInteger)) {
    fail("npm audit report is missing vulnerability totals");
  }
  const hasBlockingFinding = counts.high > 0 || counts.critical > 0;
  if ((status === 0) === hasBlockingFinding || (status !== 0 && status !== 1)) {
    fail(`npm audit exited ${status ?? "without a status"} inconsistently with its report`);
  }
  return report;
}

export function audit(omitDev = false, run = spawnSync) {
  const args = ["audit", "--json", "--audit-level=high"];
  if (omitDev) args.push("--omit=dev");
  // npm is a .cmd shim on Windows, which spawnSync can only start through a shell.
  const windows = process.platform === "win32";
  const result = run(windows ? "npm.cmd" : "npm", args, { encoding: "utf8", shell: windows });
  if (result.error || result.signal) fail(result.error?.message ?? `npm audit ended with signal ${result.signal}`);
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    fail(result.stderr || result.stdout || "npm audit did not return JSON");
  }
  return validateAuditReport(report, result.status);
}

function directAdvisories(finding) {
  if (!Array.isArray(finding.via)) fail("npm audit returned a finding without a via chain");
  return finding.via.filter(item => typeof item === "object").map(item => item.url);
}

function transitiveFindings(finding) {
  if (!Array.isArray(finding.via)) fail("npm audit returned a finding without a via chain");
  return finding.via.filter(item => typeof item === "string");
}

export function validateToolingException(report, now = Date.now()) {
  const high = Object.entries(report.vulnerabilities).filter(([, finding]) =>
    finding.severity === "high" || finding.severity === "critical",
  );
  if (high.length === 0) return false;
  if (now > TOOLING_EXCEPTION.expiresAt) fail("The temporary Next lint-tooling audit exception expired on 2026-11-30.");
  for (const [name, finding] of high) {
    const expected = TOOLING_EXCEPTION.chain.get(name);
    if (!expected) fail(`Unexpected high or critical development dependency finding: ${name}`);
    const actual = name === "braces" ? directAdvisories(finding) : transitiveFindings(finding);
    const opposite = name === "braces" ? transitiveFindings(finding) : directAdvisories(finding);
    if (opposite.length > 0 || actual.length !== expected.length || actual.some((item, index) => item !== expected[index])) {
      fail(`The ${name} finding is not exclusively caused by ${TOOLING_EXCEPTION.advisory}`);
    }
  }
  for (const name of TOOLING_EXCEPTION.packages) {
    if (!high.some(([findingName]) => findingName === name)) fail(`The expected ${name} advisory-chain finding is absent`);
  }
  return true;
}

export function main() {
  const production = audit(true);
  const productionFindings = production.metadata.vulnerabilities;
  if (productionFindings.high > 0 || productionFindings.critical > 0) {
    fail(`Production dependencies contain high or critical vulnerabilities: ${Object.keys(production.vulnerabilities).join(", ")}`);
  }
  const hasException = validateToolingException(audit(false));
  console.log("Production dependency audit clean.");
  if (hasException) console.log("Known lint-tooling advisory GHSA-vfj7-8cjw-p6xm is isolated to development dependencies; exception expires 2026-11-30.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
