import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const MINIMUM_NODE_VERSION = [20, 9];
const REQUIRED_ENVIRONMENT = [
  "NEON_AUTH_BASE_URL",
  "NEON_AUTH_COOKIE_SECRET",
  "DATABASE_URL",
];

export function inspectWorkspace({
  nodeVersion = process.versions.node,
  environment = process.env,
  git = readGit,
} = {}) {
  const checks = [];
  const [nodeMajor = 0, nodeMinor = 0] = nodeVersion.split(".").map((part) => Number.parseInt(part, 10));
  const supportedNode = nodeMajor > MINIMUM_NODE_VERSION[0]
    || (nodeMajor === MINIMUM_NODE_VERSION[0] && nodeMinor >= MINIMUM_NODE_VERSION[1]);
  checks.push({
    level: supportedNode ? "pass" : "fail",
    label: `Node.js ${nodeVersion}`,
    detail: `Node.js ${MINIMUM_NODE_VERSION.join(".")} or newer is required by Next.js`,
  });

  const remote = git(["remote", "get-url", "origin"]);
  checks.push({
    level: remote ? "pass" : "warn",
    label: remote ? "Git origin is configured" : "Git origin is not configured",
    detail: remote ? undefined : "Add the canonical repository as origin before pulling or opening a PR",
  });

  const upstream = git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"]);
  checks.push({
    level: upstream ? "pass" : "warn",
    label: upstream ? `Tracking ${upstream}` : "The current branch has no upstream",
    detail: upstream ? undefined : "Set an upstream before using git pull without arguments",
  });

  for (const name of REQUIRED_ENVIRONMENT) {
    checks.push({
      level: environment[name]?.trim() ? "pass" : "warn",
      label: environment[name]?.trim() ? `${name} is set` : `${name} is not set`,
      detail: environment[name]?.trim() ? undefined : "Required to run the authenticated application locally",
    });
  }

  const testDatabase = environment.TEST_DATABASE_URL?.trim();
  checks.push({
    level: testDatabase ? "pass" : "warn",
    label: testDatabase ? "TEST_DATABASE_URL is set" : "TEST_DATABASE_URL is not set",
    detail: testDatabase ? undefined : "Database integration tests will be skipped",
  });

  if (environment.NODE_ENV === "production") {
    for (const name of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
      const isSet = Boolean(environment[name]?.trim());
      checks.push({
        level: isSet ? "pass" : "fail",
        label: isSet ? `${name} is set` : `${name} is not set`,
        detail: isSet ? undefined : "Required for distributed rate limiting in production",
      });
    }
  }

  return checks;
}

function readGit(args) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

export function summarizeChecks(checks) {
  return {
    failures: checks.filter((check) => check.level === "fail").length,
    warnings: checks.filter((check) => check.level === "warn").length,
  };
}

function run() {
  const checks = inspectWorkspace();
  for (const check of checks) {
    const marker = check.level === "pass" ? "PASS" : check.level === "warn" ? "WARN" : "FAIL";
    process.stdout.write(`[${marker}] ${check.label}${check.detail ? `: ${check.detail}` : ""}\n`);
  }
  const summary = summarizeChecks(checks);
  process.stdout.write(`\n${checks.length} checks, ${summary.warnings} warnings, ${summary.failures} failures\n`);
  process.exitCode = summary.failures ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) run();
