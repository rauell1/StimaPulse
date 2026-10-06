import { spawnSync } from "node:child_process";

const TOOLING_EXCEPTION = {
  advisory: "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm",
  packages: new Set([
    "braces",
    "micromatch",
    "fast-glob",
    "@next/eslint-plugin-next",
    "eslint-config-next",
  ]),
  expiresAt: Date.parse("2026-11-30T23:59:59Z"),
};

function audit(omitDev = false) {
  const args = ["audit", "--json", "--audit-level=high"];
  if (omitDev) args.push("--omit=dev");
  const result = spawnSync("npm", args, { encoding: "utf8" });
  try {
    return JSON.parse(result.stdout);
  } catch {
    process.stderr.write(result.stderr || result.stdout || "npm audit did not return JSON\n");
    process.exit(1);
  }
}

const production = audit(true);
const productionFindings = production.metadata?.vulnerabilities;
if ((productionFindings?.high ?? 0) > 0 || (productionFindings?.critical ?? 0) > 0) {
  console.error("Production dependencies contain high or critical vulnerabilities.");
  console.error(Object.keys(production.vulnerabilities ?? {}).join(", "));
  process.exit(1);
}

const complete = audit(false);
const high = Object.entries(complete.vulnerabilities ?? {}).filter(([, finding]) =>
  finding.severity === "high" || finding.severity === "critical",
);
const unexpected = high.filter(([name]) => !TOOLING_EXCEPTION.packages.has(name));
const rootAdvisory = complete.vulnerabilities?.braces?.via?.some(
  (item) => typeof item === "object" && item.url === TOOLING_EXCEPTION.advisory,
);

if (Date.now() > TOOLING_EXCEPTION.expiresAt) {
  console.error("The temporary Next lint-tooling audit exception expired on 2026-11-30.");
  process.exit(1);
}
if ((high.length > 0 && !rootAdvisory) || unexpected.length > 0) {
  console.error("Unexpected high or critical development dependency findings:");
  console.error((unexpected.length ? unexpected.map(([name]) => name) : ["expected braces advisory absent"]).join(", "));
  process.exit(1);
}

console.log("Production dependency audit clean.");
if (high.length > 0) console.log("Known lint-tooling advisory GHSA-vfj7-8cjw-p6xm is isolated to development dependencies; exception expires 2026-11-30.");
