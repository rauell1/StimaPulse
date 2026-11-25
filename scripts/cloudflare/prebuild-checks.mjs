#!/usr/bin/env node
// Runs before `next build` (npm "prebuild"). On Cloudflare Workers Builds,
// which deploys every push to main, this stops a deploy when lint or unit
// tests fail (type errors are caught by `next build` itself), so production
// keeps the last good version. It does nothing on local builds, where these
// checks are run by hand or by CI.
//
// Escape hatch for an urgent fix: set SKIP_PREBUILD_CHECKS=1 as a build
// variable in the Cloudflare dashboard, then remove it again afterwards.

import { spawnSync } from "node:child_process";

const onCloudflareBuild = Boolean(process.env.WORKERS_CI || process.env.WORKERS_CI_COMMIT_SHA);
const forced = process.env.PREBUILD_CHECKS === "1";

if (process.env.SKIP_PREBUILD_CHECKS === "1") {
  console.warn("[prebuild-checks] SKIP_PREBUILD_CHECKS=1: deploying WITHOUT lint, typecheck or unit tests.");
  process.exit(0);
}
if (!onCloudflareBuild && !forced) process.exit(0);

// Unit tests must never reach a real database from the build machine, even if
// a test database variable was added to the build environment by mistake.
// Cap Vitest workers (default 2, override via VITEST_MAX_WORKERS) so shared
// Cloudflare build containers do not thrash CPU/RAM by spawning workers for
// every logical host core, and bail on first failure to keep failed deploys fast.
const testEnv = { ...process.env };
for (const name of Object.keys(testEnv)) {
  if (/^(TEST_|LOCAL_POSTGRES|ACCESS_INVITES_TEST_)/.test(name) || /_TEST_DATABASE_URL$/.test(name)) delete testEnv[name];
}
const maxWorkers = process.env.VITEST_MAX_WORKERS || "2";

// No separate typecheck: `next build`, which runs right after this, type-checks
// the project and fails the build on any type error.
// ESLint results are cached in .next/cache, which Workers Builds keeps between
// builds, so only changed files are linted again. The content strategy is
// needed because every build starts from a fresh clone with new timestamps.
const steps = [
  ["Lint", ["exec", "--", "eslint", "--max-warnings=0", "--cache", "--cache-strategy", "content", "--cache-location", ".next/cache/eslint/", "."], process.env],
  ["Dash check", ["run", "check:dashes"], process.env],
  ["Unit tests", ["exec", "--", "vitest", "run", `--maxWorkers=${maxWorkers}`, "--bail=1"], testEnv],
];

for (const [label, args, env] of steps) {
  console.log(`\n[prebuild-checks] ${label}...`);
  const result = spawnSync("npm", args, { stdio: "inherit", env });
  if (result.status !== 0) {
    console.error(`\n[prebuild-checks] ${label} failed. Build stopped, so production keeps the last good deploy.`);
    process.exit(result.status ?? 1);
  }
}
console.log("\n[prebuild-checks] All checks passed.");
