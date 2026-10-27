import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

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
  // npm is a .cmd shim on Windows; invoke via cmd.exe without shell to avoid DEP0190.
  const windows = process.platform === "win32";
  const cmd = windows ? (process.env.ComSpec || "cmd.exe") : "npm";
  const cmdArgs = windows ? ["/d", "/s", "/c", "npm", ...args] : args;
  const result = run(cmd, cmdArgs, { encoding: "utf8" });
  if (result.error || result.signal) fail(result.error?.message ?? `npm audit ended with signal ${result.signal}`);
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    fail(result.stderr || result.stdout || "npm audit did not return JSON");
  }
  return validateAuditReport(report, result.status);
}

export function blockingFindings(report) {
  return Object.entries(report.vulnerabilities)
    .filter(([, finding]) => finding.severity === "high" || finding.severity === "critical")
    .map(([name]) => name);
}

export function main() {
  for (const [scope, omitDev] of [["Production", true], ["Development", false]]) {
    const findings = blockingFindings(audit(omitDev));
    if (findings.length > 0) fail(`${scope} dependencies contain high or critical vulnerabilities: ${findings.join(", ")}`);
  }
  console.log("Dependency audit clean: no high or critical findings in production or development dependencies.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
