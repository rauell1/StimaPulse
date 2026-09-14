import { isExpectedDeployment } from "./deployment-probe";

/** Verify the commit actually served at the production alias, without an expiring API token. */
const expectedSha = (process.env.EXPECTED_SHA ?? process.env.GITHUB_SHA ?? "").trim();
const origin = process.env.PRODUCTION_URL ?? "https://energymonitoringdashboard.vercel.app";
const timeoutMs = Number(process.env.TIMEOUT_MINUTES ?? 10) * 60_000;
const pollMs = Number(process.env.POLL_SECONDS ?? 20) * 1000;

async function main() {
  if (!/^[a-f0-9]{40}$/i.test(expectedSha)) throw new Error("EXPECTED_SHA must be a full 40-character Git commit SHA.");
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isFinite(pollMs) || pollMs <= 0) throw new Error("Polling durations must be positive.");
  const url = new URL("/api/health", origin);
  if (url.protocol !== "https:") throw new Error("Production verification requires HTTPS.");
  const deadline = Date.now() + timeoutMs;
  let lastStatus = "No response";
  while (Date.now() < deadline) {
    url.searchParams.set("probe", `${expectedSha}-${Date.now()}`);
    try {
      const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) });
      const body: unknown = await response.json();
      if (response.ok && isExpectedDeployment(body, expectedSha)) {
        console.log(`OK: production serves ${expectedSha} at ${url.origin}.`);
        return;
      }
      lastStatus = `HTTP ${response.status}; expected healthy exact-commit response not yet served`;
    } catch (error) {
      lastStatus = error instanceof Error ? error.message : "Request failed";
    }
    console.log(`Waiting for production: ${lastStatus}`);
    await new Promise(resolve => setTimeout(resolve, Math.min(pollMs, Math.max(0, deadline - Date.now()))));
  }
  throw new Error(`Production did not serve ${expectedSha} within ${timeoutMs / 60_000} minutes. ${lastStatus}`);
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Production verification failed");
  process.exitCode = 1;
});
