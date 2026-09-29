import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { clamdVersion, scanBuffer } from "./clamd.mjs";
import { WorkerHealth, commandNotifier } from "./health.mjs";

const origin = new URL(process.env.STIMAPULSE_SCAN_URL || "http://localhost:3000");
if (origin.protocol !== "https:" && !(origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))) {
  throw new Error("STIMAPULSE_SCAN_URL must use HTTPS (except localhost testing)");
}
if (origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) throw new Error("Set the application origin only");
const token = process.env.MALWARE_SCAN_WORKER_TOKEN;
if (!token || token.length < 64) throw new Error("Set MALWARE_SCAN_WORKER_TOKEN to at least 64 characters");
const clamPort = Number(process.env.STIMAPULSE_CLAMD_PORT || 3310);
const pollMs = Number(process.env.STIMAPULSE_POLL_MS || 10_000);
const endpoint = new URL("/api/scan-worker", origin);
const maxBytes = 20 * 1024 * 1024;
const headers = { Authorization: `Bearer ${token}` };
const health = new WorkerHealth({
  notify: commandNotifier(process.env.STIMAPULSE_NOTIFY_COMMAND, process.env.STIMAPULSE_NOTIFY_ARGS ? JSON.parse(process.env.STIMAPULSE_NOTIFY_ARGS) : []),
  statusFile: process.env.STIMAPULSE_STATUS_FILE,
});
async function post(body) {
  const response = await fetch(endpoint, { method: "POST", headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`api_status_${response.status}`);
  return response.json();
}
async function download(job) {
  if (!Number.isSafeInteger(job.byteSize) || job.byteSize <= 0 || job.byteSize > maxBytes) throw new Error("file_size_invalid");
  const response = await fetch(endpoint, { headers: { ...headers, "x-scan-asset": job.assetId, "x-scan-attempt": job.attemptId },
    redirect: "error", signal: AbortSignal.timeout(45_000) });
  if (!response.ok || !response.body) throw new Error("download_failed");
  const chunks = []; let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > maxBytes || total > job.byteSize) throw new Error("file_size_invalid");
    chunks.push(chunk);
  }
  if (total !== job.byteSize) throw new Error("file_size_mismatch");
  return Buffer.concat(chunks);
}
console.log(`${new Date().toISOString()} Scan worker started. Files and credentials are never logged.`);
while (true) {
  try {
    let engineReady = true;
    try { health.engineInfo(await clamdVersion({ port: clamPort })); }
    catch (error) { engineReady = false; await health.failure(error); }
    if (!engineReady) {
      // Report liveness without claiming: a claim would spend one of the file's three scan attempts.
      await post({ op: "heartbeat", status: health.report() });
      console.error(`${new Date().toISOString()} ClamAV engine unavailable (${health.lastError}); not claiming files.`);
    } else {
      const { job } = await post({ op: "claim", status: health.report() });
      if (job) {
        let verdict = "error"; let sha256; let scanError;
        try {
          const bytes = await download(job);
          try {
            verdict = await scanBuffer(bytes, { port: clamPort });
            sha256 = createHash("sha256").update(bytes).digest("hex");
          } finally { bytes.fill(0); }
        } catch (error) { scanError = error; console.error(`${new Date().toISOString()} Scan attempt failed; file remains quarantined.`); }
        await post({ op: "result", assetId: job.assetId, attemptId: job.attemptId, verdict, sha256 });
        console.log(`${new Date().toISOString()} Scan result accepted: ${verdict}`);
        if (scanError) await health.failure(scanError); else await health.success();
      } else {
        await health.success();
      }
    }
  } catch (error) {
    await health.failure(error);
    console.error(`${new Date().toISOString()} Worker request failed (${health.lastError}); retrying. Unfinished leases recover automatically.`);
  }
  if (process.argv.includes("--once")) break;
  await sleep(pollMs);
}
