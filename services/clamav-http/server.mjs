import { createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { Socket } from "node:net";

const PORT = Number(process.env.PORT ?? "8080");
const CLAMD_HOST = process.env.CLAMD_HOST ?? "clamav";
const CLAMD_PORT = Number(process.env.CLAMD_PORT ?? "3310");
const MAX_BYTES = Number(process.env.MAX_SCAN_BYTES ?? String(25 * 1024 * 1024));
const SCAN_TOKEN = process.env.MALWARE_SCAN_HTTP_TOKEN ?? "";

if (SCAN_TOKEN.length < 64) {
  console.error("FATAL: MALWARE_SCAN_HTTP_TOKEN must be at least 64 characters.");
  process.exit(1);
}

const tokenDigest = createHash("sha256").update(SCAN_TOKEN).digest();

function isAuthorized(authHeader) {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const candidate = createHash("sha256").update(authHeader.slice(7)).digest();
  return timingSafeEqual(candidate, tokenDigest);
}

function clamdCommand(command, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    let output = "";
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => socket.write(`${command}\n`));
    socket.on("data", (chunk) => { output += chunk.toString("utf8"); });
    socket.on("end", () => resolve(output.trim()));
    socket.on("timeout", () => { socket.destroy(); reject(new Error("clamd timeout")); });
    socket.on("error", (err) => reject(err));
    socket.connect(CLAMD_PORT, CLAMD_HOST);
  });
}

function scanStreamWithClamd(req) {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const hash = createHash("sha256");
    let totalBytes = 0;
    let response = "";
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err);
    };

    socket.setTimeout(60_000);
    socket.on("timeout", () => fail(new Error("clamd scan timeout")));
    socket.on("error", (err) => fail(err));
    socket.on("data", (chunk) => { response += chunk.toString("utf8"); });
    socket.on("end", () => {
      if (settled) return;
      settled = true;
      const trimmed = response.replace(/\0/g, "").trim();
      const sha256 = hash.digest("hex");
      if (trimmed.endsWith("OK")) {
        resolve({ verdict: "clean", sha256, bytes: totalBytes, raw: trimmed });
      } else if (trimmed.includes("FOUND")) {
        const signature = trimmed.replace(/^stream:\s*/i, "").replace(/\s+FOUND$/i, "").trim();
        resolve({ verdict: "infected", sha256, bytes: totalBytes, signature, raw: trimmed });
      } else {
        reject(new Error(`Unexpected clamd response: ${trimmed || "empty"}`));
      }
    });

    socket.connect(CLAMD_PORT, CLAMD_HOST, () => {
      socket.write("zINSTREAM\0");
      req.on("data", (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_BYTES) {
          req.destroy();
          fail(Object.assign(new Error("Payload too large"), { statusCode: 413 }));
          return;
        }
        hash.update(chunk);
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeUInt32BE(chunk.length, 0);
        if (!socket.write(lenBuf) || !socket.write(chunk)) {
          req.pause();
          socket.once("drain", () => req.resume());
        }
      });
      req.on("end", () => {
        if (!settled) socket.write(Buffer.alloc(4));
      });
      req.on("error", (err) => fail(err));
    });
  });
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

const server = createServer(async (req, res) => {
  const path = (req.url ?? "/").split("?")[0];

  if (req.method === "GET" && path === "/health") {
    try {
      const version = await clamdCommand("VERSION");
      return sendJson(res, 200, { status: "ok", engine: version });
    } catch (err) {
      return sendJson(res, 503, { status: "unavailable", error: err instanceof Error ? err.message : "clamd error" });
    }
  }

  if (req.method === "POST" && path === "/scan") {
    if (!isAuthorized(req.headers.authorization)) {
      return sendJson(res, 401, { error: "Unauthorized" });
    }
    try {
      const [result, engine] = await Promise.all([
        scanStreamWithClamd(req),
        clamdCommand("VERSION").catch(() => "ClamAV"),
      ]);
      return sendJson(res, 200, {
        verdict: result.verdict,
        sha256: result.sha256,
        bytes: result.bytes,
        signature: result.signature ?? null,
        engine,
      });
    } catch (err) {
      const status = typeof err?.statusCode === "number" ? err.statusCode : 502;
      return sendJson(res, status, { error: err instanceof Error ? err.message : "Scan failed" });
    }
  }

  return sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`StimaPulse ClamAV HTTP scanner listening on :${PORT} (clamd=${CLAMD_HOST}:${CLAMD_PORT})`);
});
