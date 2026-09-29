// Outage/recovery drill: real clamd + real worker.mjs + an in-process fake API.
// It never uses the production token or API. Stop the scheduled worker/clamd first
// (port 3310 must be free); the drill only stops the clamd process it started.
// Real ClamAV engine + real worker process + fake application API (no production token used).
import http from "node:http"; import net from "node:net"; import { spawn } from "node:child_process";
import { once } from "node:events"; import { readFileSync, existsSync, rmSync } from "node:fs";
const D = process.env.CLAMLAB_DIR; const repo = new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
if (!D) throw new Error("Set CLAMLAB_DIR to a directory holding clamd.conf (TCPAddr 127.0.0.1, TCPSocket 3310) and a signature database");
const CLAMD = process.env.CLAMD_COMMAND || "clamd";
const token = "l".repeat(64); const log = (...a) => console.log(new Date().toISOString(), ...a);
const EICAR = Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*");
const queue = [{ id: "clean-1", bytes: Buffer.from("%PDF-1.4\n% harmless synthetic drill document\n") }, { id: "eicar-1", bytes: EICAR }];
const events = [];
const api = http.createServer(async (req, res) => {
  if (req.headers.authorization !== `Bearer ${token}`) return res.writeHead(401).end();
  if (req.method === "GET") { const f = queue.find(q => q.id === req.headers["x-scan-asset"]); return res.writeHead(f ? 200 : 409).end(f?.bytes); }
  let raw = ""; for await (const c of req) raw += c; const body = JSON.parse(raw);
  events.push({ at: Date.now(), ...body });
  if (body.op === "claim") { const n = queue.find(q => !q.claimed); if (n) n.claimed = true;
    return res.end(JSON.stringify({ job: n ? { assetId: n.id, attemptId: "att-" + n.id, byteSize: n.bytes.length, leaseMs: 300000 } : null })); }
  res.end(JSON.stringify({ accepted: true }));
});
api.listen(0, "127.0.0.1"); await once(api, "listening");
const startClamd = async () => {
  const p = spawn(CLAMD, ["--config-file", `${D}/clamd.conf`], { stdio: "ignore" });
  for (let i = 0; i < 100; i++) { try { await new Promise((ok, no) => net.connect(3310, "127.0.0.1").on("connect", function () { this.destroy(); ok(); }).on("error", no)); return p; } catch { await new Promise(r => setTimeout(r, 200)); } }
  throw new Error("clamd did not start");
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (pred, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (pred()) return true; await wait(100); } return false; };
for (const f of [`${D}/notes.log`, `${D}/status.json`]) if (existsSync(f)) rmSync(f);
let clamd = await startClamd(); log("clamd started pid", clamd.pid);
const worker = spawn(process.execPath, [`${repo}/scripts/scan-worker/worker.mjs`], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
  STIMAPULSE_SCAN_URL: `http://127.0.0.1:${api.address().port}`, MALWARE_SCAN_WORKER_TOKEN: token, STIMAPULSE_POLL_MS: "500",
  STIMAPULSE_NOTIFY_COMMAND: process.execPath, STIMAPULSE_NOTIFY_ARGS: JSON.stringify([`${repo}/scripts/scan-worker/notify-record.test-helper.mjs`, `${D}/notes.log`]),
  STIMAPULSE_STATUS_FILE: `${D}/status.json` } });
let wlog = ""; worker.stdout.on("data", d => wlog += d); worker.stderr.on("data", d => wlog += d);
const results = () => events.filter(e => e.op === "result");
const t0 = Date.now();
await until(() => results().length >= 2);
log("RESULT clean-1:", results().find(r => r.assetId === "clean-1")?.verdict, "eicar-1:", results().find(r => r.assetId === "eicar-1")?.verdict, `(${Date.now() - t0} ms)`);
const firstClaim = events.find(e => e.op === "claim"); log("heartbeat status:", JSON.stringify(firstClaim.status));
// Outage: stop only the clamd process this drill started.
const outageAt = Date.now(); clamd.kill("SIGTERM"); await once(clamd, "exit"); log("clamd stopped");
queue.push({ id: "queued-during-outage", bytes: Buffer.from("%PDF-1.4\n% second harmless file\n") });
await until(() => existsSync(`${D}/notes.log`) && readFileSync(`${D}/notes.log`, "utf8").includes("clamd_unavailable"), 30000);
log("outage detected locally after", Date.now() - outageAt, "ms");
const during = events.filter(e => e.at > outageAt);
log("during outage: ops", JSON.stringify([...new Set(during.map(e => e.op))]), "claims:", during.filter(e => e.op === "claim").length, "lastError:", during.at(-1)?.status?.lastError);
log("status.json:", readFileSync(`${D}/status.json`, "utf8").replace(/\s+/g, " "));
log("queued file claimed during outage?", Boolean(queue.at(-1).claimed));
const restartAt = Date.now(); clamd = await startClamd(); log("clamd restarted pid", clamd.pid);
await until(() => results().some(r => r.assetId === "queued-during-outage"));
log("RESULT queued-during-outage:", results().find(r => r.assetId === "queued-during-outage")?.verdict, `recovered ${Date.now() - restartAt} ms after restart`);
await until(() => readFileSync(`${D}/notes.log`, "utf8").trim().split("\n").length >= 3, 10000);
log("notifications:\n" + readFileSync(`${D}/notes.log`, "utf8"));
log("worker log contains token?", wlog.includes(token), "contains file text?", wlog.includes("harmless"));
log("worker log tail:\n" + wlog.trim().split("\n").slice(-4).join("\n"));
worker.kill(); clamd.kill("SIGTERM"); api.close();
