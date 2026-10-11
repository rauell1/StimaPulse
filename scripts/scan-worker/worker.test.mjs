import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import http from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseVersion, clamdVersion } from "./clamd.mjs";
import { WorkerHealth, errorCode } from "./health.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const token = "t".repeat(64);
const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

/**
 * The fake clamd reports definitions one hour old in ClamAV's own date
 * format. A fixed date here aged past the 48-hour staleness limit and made
 * the worker tests fail on the calendar, not on a code change.
 */
function clamDate(date) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = value => String(value).padStart(2, "0");
  return `${days[date.getDay()]} ${months[date.getMonth()]} ${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${date.getFullYear()}`;
}
const DEFINITIONS_DATE = clamDate(new Date(Math.floor((Date.now() - 60 * 60 * 1000) / 1000) * 1000));

/** Minimal clamd: VERSION and INSTREAM with EICAR detection by content. */
async function fakeClamd() {
  const server = net.createServer(socket => {
    let buffer = Buffer.alloc(0);
    socket.on("data", chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.subarray(0, 10).toString() === "zVERSION\0") return socket.end(`ClamAV 1.4.3/27777/${DEFINITIONS_DATE}\0`);
      if (buffer.subarray(0, 10).toString() !== "zINSTREAM\0") return;
      let offset = 10; const parts = [];
      while (offset + 4 <= buffer.length) {
        const length = buffer.readUInt32BE(offset);
        if (length === 0) {
          const payload = Buffer.concat(parts).toString();
          return socket.end(payload.includes("EICAR-STANDARD") ? "stream: Eicar-Signature FOUND\0" : "stream: OK\0");
        }
        if (offset + 4 + length > buffer.length) return;
        parts.push(buffer.subarray(offset + 4, offset + 4 + length)); offset += 4 + length;
      }
    });
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  return server;
}

/** Fake application API that serves queued files and records every worker request. */
async function fakeApi(files) {
  const requests = [];
  const server = http.createServer(async (request, response) => {
    if (request.headers.authorization !== `Bearer ${token}`) { response.writeHead(401).end(); return; }
    if (request.method === "GET") {
      const file = files.find(f => f.assetId === request.headers["x-scan-asset"]);
      requests.push({ method: "GET", assetId: request.headers["x-scan-asset"] });
      response.writeHead(file ? 200 : 409).end(file?.bytes); return;
    }
    let raw = ""; for await (const chunk of request) raw += chunk;
    const body = JSON.parse(raw); requests.push(body);
    if (body.op === "claim") {
      const next = files.find(f => !f.claimed);
      if (next) next.claimed = true;
      response.end(JSON.stringify({ job: next ? { assetId: next.assetId, attemptId: "attempt-" + next.assetId, byteSize: next.bytes.length, leaseMs: 300000 } : null }));
    } else response.end(JSON.stringify({ accepted: true }));
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  return { server, requests, url: `http://127.0.0.1:${server.address().port}` };
}

function startWorker({ apiUrl, clamPort, extraEnv = {}, once: runOnce = true, durationMs }) {
  const child = spawn(process.execPath, [join(here, "worker.mjs"), ...(runOnce ? ["--once"] : [])], {
    env: { ...process.env, STIMAPULSE_SCAN_URL: apiUrl, MALWARE_SCAN_WORKER_TOKEN: token, STIMAPULSE_CLAMD_PORT: String(clamPort), STIMAPULSE_POLL_MS: "50", ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = ""; child.stdout.on("data", d => { output += d; }); child.stderr.on("data", d => { output += d; });
  if (durationMs) setTimeout(() => child.kill(), durationMs);
  return { child, completed: once(child, "exit").then(() => output) };
}
async function runWorker(options) { return startWorker(options).completed; }
async function waitFor(condition, description) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try { if (await condition()) return; }
    catch (error) { if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error; }
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  assert.fail(`Timed out waiting for ${description}`);
}

test("clean file: heartbeat carries engine identity, verdict is clean with the file digest, and nothing sensitive is logged", async () => {
  const clamd = await fakeClamd();
  const bytes = Buffer.from("%PDF-1.4 harmless synthetic test document");
  const api = await fakeApi([{ assetId: "a1", bytes }]);
  try {
    const output = await runWorker({ apiUrl: api.url, clamPort: clamd.address().port });
    const [claim, , result] = api.requests;
    assert.equal(claim.op, "claim");
    assert.deepEqual(claim.status, { workerVersion: "2", consecutiveErrors: 0, engine: "ClamAV 1.4.3/27777", definitionsAt: new Date(DEFINITIONS_DATE).toISOString() });
    assert.deepEqual(result, { op: "result", assetId: "a1", attemptId: "attempt-a1", verdict: "clean", sha256: createHash("sha256").update(bytes).digest("hex") });
    assert.ok(!output.includes(token) && !output.includes("harmless synthetic"));
  } finally { clamd.close(); api.server.close(); }
});

test("EICAR test string is reported infected, never clean", async () => {
  const clamd = await fakeClamd();
  const api = await fakeApi([{ assetId: "e1", bytes: Buffer.from(EICAR) }]);
  try {
    await runWorker({ apiUrl: api.url, clamPort: clamd.address().port });
    assert.equal(api.requests.find(r => r.op === "result").verdict, "infected");
  } finally { clamd.close(); api.server.close(); }
});

test("offline ClamAV: heartbeat-only polls claim nothing, one local notification is raised, and the same process recovers", async () => {
  const dir = await mkdtemp(join(tmpdir(), "scan-worker-"));
  const log = join(dir, "notifications.log");
  const statusFile = join(dir, "status.json");
  // A closed port stands in for a stopped clamd.
  const probe = net.createServer(); probe.listen(0, "127.0.0.1"); await once(probe, "listening");
  const port = probe.address().port; probe.close(); await once(probe, "close");
  const api = await fakeApi([{ assetId: "q1", bytes: Buffer.from("queued while offline") }]);
  let clamd;
  let worker;
  try {
    worker = startWorker({ apiUrl: api.url, clamPort: port, once: false, extraEnv: {
      STIMAPULSE_NOTIFY_COMMAND: process.execPath, STIMAPULSE_STATUS_FILE: statusFile,
      STIMAPULSE_NOTIFY_ARGS: JSON.stringify([join(here, "notify-record.test-helper.mjs"), log]) } });
    await waitFor(async () => api.requests.length >= 3 && JSON.parse(await readFile(statusFile, "utf8")).healthy === false &&
      (await readFile(log, "utf8")).includes("attention "), "three offline polls and a persisted unhealthy notification");
    const offline = [...api.requests];
    assert.ok(offline.length >= 3);
    assert.ok(offline.every(r => r.op === "heartbeat"), "no claim while the engine is down");
    assert.equal(offline.at(-1).status.lastError, "clamd_unavailable");
    assert.equal(JSON.parse(await readFile(statusFile, "utf8")).healthy, false);
    clamd = await fakeClamdOn(port); // engine returns on the same port
    await waitFor(async () => api.requests.some(r => r.op === "result") &&
      JSON.parse(await readFile(statusFile, "utf8")).healthy === true && (await readFile(log, "utf8")).includes("recovered "), "a clean scan and a persisted recovery notification");
    worker.child.kill(); await worker.completed;
    assert.equal(api.requests.find(r => r.op === "result")?.verdict, "clean", "the file queued during the outage is scanned");
    const notes = (await readFile(log, "utf8")).trim().split("\n");
    assert.equal(notes.length, 2);
    assert.match(notes[0], /^attention .*repeated_errors:clamd_unavailable.*quarantined/);
    assert.match(notes[1], /^recovered /);
    assert.equal(JSON.parse(await readFile(statusFile, "utf8")).healthy, true);
  } finally { if (worker && worker.child.exitCode === null && worker.child.signalCode === null) { worker.child.kill(); await worker.completed; } clamd?.close(); api.server.close(); await rm(dir, { recursive: true, force: true }); }
});

test("unreachable application API triggers the local notification path", async () => {
  const dir = await mkdtemp(join(tmpdir(), "scan-worker-"));
  const log = join(dir, "notifications.log");
  const clamd = await fakeClamd();
  const probe = net.createServer(); probe.listen(0, "127.0.0.1"); await once(probe, "listening");
  const apiPort = probe.address().port; probe.close(); await once(probe, "close");
  let worker;
  try {
    worker = startWorker({ apiUrl: `http://127.0.0.1:${apiPort}`, clamPort: clamd.address().port, once: false,
      extraEnv: { STIMAPULSE_NOTIFY_COMMAND: process.execPath, STIMAPULSE_NOTIFY_ARGS: JSON.stringify([join(here, "notify-record.test-helper.mjs"), log]) } });
    await waitFor(async () => (await readFile(log, "utf8")).includes("repeated_errors:network_unavailable"), "the network failure notification");
    worker.child.kill(); const output = await worker.completed;
    assert.match(await readFile(log, "utf8"), /^attention .*repeated_errors:network_unavailable/);
    assert.match(output, /Worker request failed \(network_unavailable\)/);
  } finally { if (worker && worker.child.exitCode === null && worker.child.signalCode === null) { worker.child.kill(); await worker.completed; } clamd.close(); await rm(dir, { recursive: true, force: true }); }
});

async function fakeClamdOn(port) {
  const template = await fakeClamd();
  const listener = template.listeners("connection")[0];
  template.close();
  const server = net.createServer(listener);
  server.listen(port, "127.0.0.1"); await once(server, "listening");
  return server;
}

test("version parsing and error codes never pass free text through", async () => {
  assert.deepEqual(parseVersion("ClamAV 1.4.1/27400/Mon Sep 28 08:25:44 2026"), { engine: "ClamAV 1.4.1/27400", definitionsAt: new Date("Mon Sep 28 08:25:44 2026").toISOString() });
  assert.deepEqual(parseVersion("ClamAV 1.4.1"), { engine: "ClamAV 1.4.1", definitionsAt: undefined });
  assert.throws(() => parseVersion("garbage"));
  assert.equal(errorCode(new Error("C:\\Users\\roy\\secret.pdf could not be read")), "unexpected_error");
  assert.equal(errorCode(new Error("fetch failed")), "network_unavailable");
  assert.equal(errorCode(new Error("api_status_503")), "api_status_503");
  const closed = net.createServer(); closed.listen(0, "127.0.0.1"); await once(closed, "listening");
  const port = closed.address().port; closed.close(); await once(closed, "close");
  await assert.rejects(clamdVersion({ port }), /clamd_unavailable/);
});

test("stale definitions are flagged and notified once", async () => {
  const notes = [];
  const health = new WorkerHealth({ notify: async (m, u) => { notes.push([u, m]); }, now: () => Date.parse("2026-10-05T00:00:00Z") });
  health.engineInfo({ engine: "ClamAV 1.4.1/27400", definitionsAt: "2026-09-28T00:00:00.000Z" });
  assert.equal(await health.success(), "definitions_stale");
  assert.equal(await health.success(), "definitions_stale");
  assert.equal(notes.length, 1);
  health.engineInfo({ engine: "ClamAV 1.4.1/27500", definitionsAt: "2026-10-04T20:00:00.000Z" });
  assert.equal(await health.success(), null);
  assert.deepEqual(notes.map(n => n[0]), [true, false]);
});
