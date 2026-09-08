/**
 * Deploy-verification gate: after a push to main, confirms Vercel's
 * production deployment actually runs the pushed commit and is READY. This
 * catches the failure mode where a push lands on the git remote but the
 * production deploy lags, errors, or never triggers - so "main is green"
 * never silently means "production is behind".
 *
 * Usage (CI or locally):
 *   VERCEL_TOKEN=<access-token> EXPECTED_SHA=<commit> npm run deploy:verify
 *
 * Env:
 *   VERCEL_TOKEN      - required. Vercel access token (dashboard > Account >
 *                       Settings > Tokens). Also accepted: a CLI token.
 *   EXPECTED_SHA      - required. The commit that must be deployed (GITHUB_SHA
 *                       in CI).
 *   VERCEL_PROJECT_ID - default prj_nEvHvlSqD73pU2UMO53oRvQH2eCY
 *   VERCEL_TEAM_ID    - default team_dexcJME1NOvfDttJI51sZGYV
 *   TIMEOUT_MINUTES   - how long to wait for the build (default 10)
 *   POLL_SECONDS      - poll interval (default 20)
 *
 * Exit code 0 = a production deployment for EXPECTED_SHA is READY. Exit code
 * 1 = not found in time, errored, or configuration missing (fail closed).
 */

const token = process.env.VERCEL_TOKEN?.trim().replace(/^Bearer\s+/i, "");
if (!token) {
  throw new Error(
    "VERCEL_TOKEN is required and must contain a valid Vercel access token. Create one at https://vercel.com/account/settings/tokens (or reuse a CLI token) and store it as the VERCEL_TOKEN GitHub secret.",
  );
}
const expectedSha = (process.env.EXPECTED_SHA ?? process.env.GITHUB_SHA ?? "").trim().toLowerCase();
if (!expectedSha) {
  throw new Error("EXPECTED_SHA is required (set it to the pushed commit, e.g. GITHUB_SHA in CI).");
}
const projectId = process.env.VERCEL_PROJECT_ID ?? "prj_nEvHvlSqD73pU2UMO53oRvQH2eCY";
const teamId = process.env.VERCEL_TEAM_ID ?? "team_dexcJME1NOvfDttJI51sZGYV";
const timeoutMs = (Number(process.env.TIMEOUT_MINUTES ?? 10) || 10) * 60_000;
const pollMs = (Number(process.env.POLL_SECONDS ?? 20) || 20) * 1000;

type Deployment = {
  uid?: string;
  url?: string;
  state?: string;
  readyState?: string;
  createdAt?: number;
  meta?: { githubCommitSha?: string; githubCommitRef?: string };
};

async function latestDeployments(): Promise<Deployment[]> {
  const url = `https://api.vercel.com/v6/deployments?projectId=${projectId}&teamId=${teamId}&target=production&limit=20`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    throw new Error(`Vercel API returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = (await res.json()) as { deployments?: Deployment[] };
  return data.deployments ?? [];
}

function stateOf(d: Deployment): string {
  return (d.readyState ?? d.state ?? "unknown").toUpperCase();
}

function shaOf(d: Deployment): string {
  return (d.meta?.githubCommitSha ?? "").toLowerCase();
}

function matches(d: Deployment): boolean {
  const s = shaOf(d);
  return s === expectedSha || (s.length >= 12 && expectedSha.startsWith(s.slice(0, 12)));
}

function describe(d: Deployment): string {
  const ts = d.createdAt ? new Date(d.createdAt).toISOString() : "?";
  return `${stateOf(d)} ${shaOf(d).slice(0, 12)} ${d.url ?? d.uid ?? "?"} (${ts})`;
}

async function main() {
  const deadline = Date.now() + timeoutMs;
  let attempts = 0;
  while (Date.now() < deadline) {
    attempts++;
    const deps = await latestDeployments();
    const match = deps.find(matches);
    if (match) {
      const state = stateOf(match);
      if (state === "READY") {
        console.log(`OK: production deployment for ${expectedSha.slice(0, 12)} is READY (${match.url}).`);
        return;
      }
      if (state === "ERROR" || state === "CANCELED") {
        console.error(`Production deployment for ${expectedSha.slice(0, 12)} is ${state}:`);
        console.error(`  ${describe(match)}`);
        console.error("Check the build logs in the Vercel dashboard before treating main as deployed.");
        process.exitCode = 1;
        return;
      }
      console.log(`attempt ${attempts}: found ${expectedSha.slice(0, 12)} - building (${state})...`);
    } else {
      const newest = deps[0];
      const newestLine = newest ? `newest production deployment: ${describe(newest)}` : "no production deployments found";
      console.log(`attempt ${attempts}: waiting for ${expectedSha.slice(0, 12)} to appear (${newestLine})...`);
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }

  const deps = await latestDeployments();
  console.error(`Timed out after ${timeoutMs / 60_000}min waiting for production deployment of ${expectedSha}.`);
  console.error("Recent production deployments:");
  for (const d of deps.slice(0, 8)) console.error(`  ${describe(d)}`);
  console.error("This push likely did not trigger (or failed) a production deploy on Vercel.");
  process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
