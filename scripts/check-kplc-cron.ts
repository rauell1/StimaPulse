import { readJobResponse } from "./kplc-cron-probe";

async function main() {
  const origin = new URL(process.env.PRODUCTION_URL ?? "https://energymonitoringdashboard.vercel.app");
  if (origin.protocol !== "https:" || origin.username || origin.password) throw new Error("PRODUCTION_URL must be an HTTPS app URL without credentials.");
  const run = process.argv.includes("--run");
  let expectedRunId: string | undefined;
  if (run) {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 16) throw new Error("Set CRON_SECRET securely before using --run. Never put it in the URL.");
    const response = await fetch(new URL("/api/cron/scan-kplc-tariffs", origin), {
      headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    expectedRunId = (await readJobResponse(response, "run")).runId;
  }
  const response = await fetch(new URL("/api/cron/scan-kplc-tariffs/status", origin), {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000),
  });
  const result = await readJobResponse(response, "status");
  if (expectedRunId && result.runId !== expectedRunId) throw new Error("Stored run ID differs from the run just triggered. Refresh the job status to investigate.");
  console.log(`OK: ${origin.origin} recorded a successful tariff scan at ${result.checkedAt}; price version ${result.version}.`);
  console.log(result.monthlyChargesUpdated ? "Monthly charges were also checked." : "Monthly charges retain their previously dated values; they were not refreshed in this scan.");
  console.log("This verifies the endpoint and recorded run, not cron-job.org schedule activation.");
}

main().catch(() => {
  // Avoid logging exception details that may contain request headers or injected credentials.
  console.error("Tariff job verification failed. Check /api/cron/scan-kplc-tariffs/status, the deployment URL and cron-job.org authorization.");
  process.exitCode = 1;
});
