import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { scanBuffer } from "./clamd.mjs";

const origin = new URL(process.env.STIMAPULSE_SCAN_URL || "http://localhost:3000");
if (origin.protocol !== "https:" && !(origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))) {
  throw new Error("STIMAPULSE_SCAN_URL must use HTTPS (except localhost testing)");
}
if (origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) throw new Error("Set the application origin only");
const token = process.env.MALWARE_SCAN_WORKER_TOKEN;
if (!token || token.length < 64) throw new Error("Set MALWARE_SCAN_WORKER_TOKEN to at least 64 characters");
const endpoint = new URL("/api/scan-worker", origin);
const maxBytes = 20 * 1024 * 1024;
const headers = { Authorization: `Bearer ${token}` };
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
console.log("Scan worker started. Files and credentials are never logged.");
while (true) {
  try {
    const { job } = await post({ op: "claim" });
    if (job) {
      let verdict = "error"; let sha256;
      try {
        const bytes = await download(job);
        try {
          verdict = await scanBuffer(bytes);
          sha256 = createHash("sha256").update(bytes).digest("hex");
        } finally { bytes.fill(0); }
      } catch { console.error("Scan attempt failed; file remains quarantined."); }
      await post({ op: "result", assetId: job.assetId, attemptId: job.attemptId, verdict, sha256 });
      console.log(`Scan result accepted: ${verdict}`);
    }
  } catch { console.error("Worker request failed; retrying. Unfinished leases recover automatically."); }
  if (process.argv.includes("--once")) break;
  await sleep(10_000);
}
